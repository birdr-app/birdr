import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGame } from '../context/GameContext';
import { useVisualStyle } from '../context/VisualStyleContext';
import { useTranslation } from '../i18n/TranslationContext';
import { speciesLanguageFromAppLocale } from '../i18n/appLocales';
import { trackFeature } from '../api/analytics';
import { ensureFreshAccessToken } from '../api/auth';
import { getChallengeQuestion, submitChallengeAnswer, type ChallengeQuestion, type QuestionOption } from '../api/challenge';
import { apiUrl } from '../api/config';
import { loadCountries, type Country } from '../api/countries';
import { createGame, postQuestionMediaReady } from '../api/games';
import * as playerApi from '../api/player';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CountryRegionSelect } from '../components/CountryRegionSelect';
import { LanguageSelect } from '../components/LanguageSelect';
import { QuestionLoadingFeather } from '../components/QuestionLoadingFeather';
import { getMoodImage } from '../constants/birdrMoodImages';
import { matchCountry, resolveDefaultCountry } from '../lib/countryPreference';
import { deviceRegion, markOnboardingSeen } from '../lib/onboarding';
import { BLOCK_LENGTH, FIRST_BLOCK_LEVEL, generatedPlayerName, secondBlockLevel, verdictLevel } from '../game/placement';
import { CachedRemoteImage, remotePlayImageSource } from '../components/CachedRemoteImage';
import { PLAY_LEVEL_ORDER, settingsFromPlayLevel, type PlayLevel } from '../game/playLevel';
import { mediaArrayLengthForQuestion, mediaSlotIndexFromQuestion } from '../utils/questionMediaIndex';
import { playPreviewSrc } from '../utils/playImageUrl';
import { TABLET_PAGE_PADDING } from '../lib/tabletLayout';
import { AnswerGrid, MediaSlot, tabletAnswerStyle, useTabletStage } from '../components/PlayStage';
import { colors } from '../theme';

type Step = 'welcome' | 'setup' | 'quiz' | 'between' | 'verdict' | 'next';

/** Photos to try before giving up on a question's picture. */
const PHOTO_ATTEMPTS = 3;

function Primary({ label, onPress, disabled, testID }: { label: string; onPress: () => void; disabled?: boolean; testID: string }) {
  return (
    <TouchableOpacity
      style={[styles.primary, disabled && styles.disabled]}
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      accessibilityRole="button"
    >
      <Text style={styles.primaryText}>{label}</Text>
    </TouchableOpacity>
  );
}

function Quiet({ label, onPress, testID }: { label: string; onPress: () => void; testID: string }) {
  return (
    <TouchableOpacity style={styles.quiet} onPress={onPress} testID={testID} accessibilityRole="button">
      <Text style={styles.quietText}>{label}</Text>
    </TouchableOpacity>
  );
}

/** Four questions of one level; calls onDone with the number answered correctly. */
function Block({ level, playerToken, onDone, stageHeight }: { level: PlayLevel; playerToken: string; onDone: (score: number) => void; stageHeight?: number }) {
  const { t } = useTranslation();
  const { tablet, width } = useTabletStage();
  const { country, language } = useGame();
  const gameToken = useRef('');
  const [question, setQuestion] = useState<ChallengeQuestion | null>(null);
  const [answered, setAnswered] = useState(0);
  const [ready, setReady] = useState(false);
  const [picked, setPicked] = useState<{ answer: number; correct: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const score = useRef(0);
  const [feedback, setFeedback] = useState<{ correct: boolean; name: string } | null>(null);
  const [brokenPhotos, setBrokenPhotos] = useState(0);
  const started = useRef(false);

  const loadQuestion = useCallback(async () => {
    setFailed(false);
    try {
      if (!gameToken.current) {
        const game = await createGame(playerToken, {
          ...settingsFromPlayLevel(level),
          country: country?.code ?? '',
          language,
          length: String(BLOCK_LENGTH),
          media: 'images',
          multiplayer: false,
          game_type: 'placement',
        });
        if (!game) throw new Error('No game');
        gameToken.current = game.token;
      }
      const next = await getChallengeQuestion(gameToken.current, playerToken, { cacheBust: true });
      if (!next) throw new Error('No question');
      setReady(false);
      setPicked(null);
      setFeedback(null);
      setBrokenPhotos(0);
      setQuestion(next);
    } catch {
      setQuestion(null);
      setFailed(true);
    }
  }, [country?.code, language, level, playerToken]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void loadQuestion();
  }, [loadQuestion]);

  const imageReady = () => {
    setReady(true);
    if (question?.id) postQuestionMediaReady(question.id, playerToken).catch(() => {});
  };

  const answer = async (option: QuestionOption) => {
    if (!question || picked || !ready) return;
    setPicked({ answer: option.id, correct: 0 });
    try {
      const result = await submitChallengeAnswer(
        { question_id: question.id, answer_id: option.id, player_token: playerToken },
        playerToken,
      );
      if (result?.correct) score.current += 1;
      const species = result?.species as QuestionOption | undefined;
      setPicked({ answer: option.id, correct: species?.id ?? 0 });
      setFeedback({ correct: !!result?.correct, name: species?.name_translated || species?.name || '' });
    } catch {
      setQuestion(null);
      setFailed(true);
    }
  };

  /** The player decides when to move on, so there is time to look at the right answer. */
  const next = () => {
    const done = answered + 1;
    setAnswered(done);
    if (done >= BLOCK_LENGTH) onDone(score.current);
    else void loadQuestion();
  };

  if (failed) {
    return (
      <>
        <Text style={styles.text}>{t('onb_error')}</Text>
        <Primary label={t('onb_retry')} onPress={() => void loadQuestion()} testID="welcome.retry" />
      </>
    );
  }
  if (!question) return <QuestionLoadingFeather height={260} testID="welcome.loading" />;

  const photos = mediaArrayLengthForQuestion(question, 'images');
  const first = mediaSlotIndexFromQuestion({ number: question.number ?? 0 }, photos);
  // A photo that doesn't load makes way for the next one.
  const slot = photos ? (first + brokenPhotos) % photos : first;
  const imageFailed = () => {
    if (brokenPhotos + 1 < Math.min(PHOTO_ATTEMPTS, photos)) setBrokenPhotos(brokenPhotos + 1);
    else imageReady();
  };
  const url = question.images?.[slot]?.url;

  const result = feedback ? (
    <>
      <Text style={styles.text}>
        {feedback.correct ? t('correct') : `${t('incorrect')}: ${feedback.name}`}
      </Text>
      <Primary label={t('continue')} onPress={next} testID="welcome.next" />
    </>
  ) : null;

  return (
    <View style={[styles.block, tablet && { minHeight: stageHeight }]}>
      <Text style={styles.progress}>
        {t('onb_question', { n: Math.min(answered + 1, BLOCK_LENGTH), total: BLOCK_LENGTH })}
      </Text>
      {url ? (
        <MediaSlot fill={tablet}>
          {(slotHeight) => (
            <CachedRemoteImage
              key={`${question.id}-${slot}`}
              source={remotePlayImageSource(playPreviewSrc(url.startsWith('http') ? url : apiUrl(url)))}
              style={[styles.photo, !!slotHeight && { height: slotHeight }]}
              contentFit="contain"
              onLoad={imageReady}
              onError={imageFailed}
            />
          )}
        </MediaSlot>
      ) : null}
      <AnswerGrid tablet={tablet} width={width}>
      {(question.options ?? []).map((option) => (
        <TouchableOpacity
          key={option.id}
          style={[
            styles.option,
            tablet && tabletAnswerStyle,
            !ready && styles.disabled,
            picked?.correct === option.id && styles.optionCorrect,
            !!picked?.correct && picked.answer === option.id && picked.correct !== option.id && styles.optionWrong,
          ]}
          onPress={() => void answer(option)}
          disabled={!ready || !!picked}
          testID={`welcome.option.${option.id}`}
          accessibilityRole="button"
        >
          <Text style={styles.primaryText}>{option.name_translated || option.name}</Text>
        </TouchableOpacity>
      ))}
      </AnswerGrid>
      {tablet ? <View style={styles.resultSlot}>{result}</View> : result}
    </View>
  );
}

export function WelcomeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>();
  const insets = useSafeAreaInsets();
  const { t, locale } = useTranslation();
  const { tablet, onViewportLayout, stageHeight } = useTabletStage();
  const { visualStyle } = useVisualStyle();
  const {
    country,
    setCountry,
    countryReady,
    language,
    setLanguage,
    markSpeciesLanguageUserChosen,
    isSpeciesLanguageUserChosen,
    setPlayLevel,
    rememberPlayLevel,
    setPlayer,
    setPlayerName,
  } = useGame();
  const [step, setStep] = useState<Step>('welcome');
  const [countries, setCountries] = useState<Country[]>([]);
  const [playerToken, setPlayerToken] = useState('');
  const [blockLevel, setBlockLevel] = useState<PlayLevel>(FIRST_BLOCK_LEVEL);
  const [block, setBlock] = useState(1);
  const [verdict, setVerdict] = useState<PlayLevel>('beginner');
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void markOnboardingSeen();
    void trackFeature('/onboarding/shown');
    loadCountries()
      .then((list) => setCountries(list.filter((c) => !c.code.includes('NL-NH'))))
      .catch(() => {});
  }, []);

  // Guess the bird-name language from the app language, unless one was picked before.
  // Someone who already played (opened from the menu) keeps their names.
  useEffect(() => {
    void AsyncStorage.getItem(playerApi.PLAYER_TOKEN_STORAGE_KEY).then((token) => {
      if (!token && !isSpeciesLanguageUserChosen()) setLanguage(speciesLanguageFromAppLocale(locale));
    });
  }, [locale, setLanguage, isSpeciesLanguageUserChosen]);

  // Guess the country: stored choice, then location, then the device region.
  useEffect(() => {
    if (!countryReady || country?.code || !countries.length) return;
    void resolveDefaultCountry(countries, null).then((guess) => {
      const found = guess ?? matchCountry(countries, deviceRegion());
      if (found) setCountry(found);
    });
  }, [countryReady, country?.code, countries, setCountry]);

  /** Leave the welcome screen for good, with Home underneath the chosen screen. */
  const leave = (name?: string, params?: object) => {
    navigation.reset({
      index: name ? 1 : 0,
      routes: name ? [{ name: 'Home' }, { name, params }] : [{ name: 'Home' }],
    });
  };

  const skip = () => {
    void trackFeature('/onboarding/skipped', { step });
    leave();
  };

  const startQuestions = async () => {
    setBusy(true);
    setFailed(false);
    try {
      // Opened again from the menu: stay the same player.
      const stored = await AsyncStorage.getItem(playerApi.PLAYER_TOKEN_STORAGE_KEY);
      if (stored) {
        setPlayerToken(stored);
        setStep('quiz');
        return;
      }
      const player = await playerApi.createPlayer(generatedPlayerName(), language, await ensureFreshAccessToken());
      if (!player) throw new Error('No player');
      await AsyncStorage.setItem(playerApi.PLAYER_TOKEN_STORAGE_KEY, player.token);
      setPlayer(player);
      setPlayerName(player.name);
      setPlayerToken(player.token);
      setStep('quiz');
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const saveLevel = (level: PlayLevel) => {
    setVerdict(level);
    setPlayLevel(level);
    void rememberPlayLevel(level);
  };

  const blockDone = (score: number) => {
    void trackFeature(`/onboarding/block-${block}`, { score, level: blockLevel });
    if (block === 1) {
      setBlockLevel(secondBlockLevel(score));
      setStep('between');
      return;
    }
    saveLevel(verdictLevel(blockLevel, score));
    setStep('verdict');
  };

  const go = (choice: string, name?: string, params?: object) => {
    void trackFeature('/onboarding/next', { choice });
    leave(name, params);
  };

  const others: { choice: string; screen: string; label: string }[] = [
    ...(country?.code === 'NL' && locale === 'nl' ? [{ choice: 'course', screen: 'Course', label: t('course_title') }] : []),
    { choice: 'journey', screen: 'BirdrJourneyIntro', label: t('country_challenge') },
    { choice: 'survival', screen: 'SurvivalStart', label: t('survival') },
    { choice: 'league', screen: 'League', label: t('onb_league') },
    ...(locale === 'en' || locale === 'nl' ? [{ choice: 'trip', screen: 'TripList', label: t('onb_trip') }] : []),
  ];

  const betweenKey =
    blockLevel === 'advanced' ? 'onb_between_up' : blockLevel === 'novice' ? 'onb_between_mid' : 'onb_between_same';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, tablet && styles.contentTablet, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}
      onLayout={onViewportLayout}
    >
      {step === 'welcome' && (
        <>
          <Image source={getMoodImage('success', visualStyle)} style={styles.mascot} resizeMode="contain" />
          <Text style={styles.title}>{t('onb_title')}</Text>
          <Text style={styles.text}>{t('onb_subtitle')}</Text>
          <Primary label={t('onb_start')} testID="welcome.start" onPress={() => {
            void trackFeature('/onboarding/started');
            setStep('setup');
          }} />
          <Quiet label={t('onb_skip')} onPress={skip} testID="welcome.skip" />
        </>
      )}
      {step === 'setup' && (
        <>
          <Text style={styles.title}>{t('onb_setup_title')}</Text>
          <Text style={styles.label}>{t('select_country')}</Text>
          <CountryRegionSelect
            countries={countries}
            value={country ?? null}
            onChange={(c) => c && setCountry(c)}
            testID="welcome.country"
          />
          <Text style={styles.label}>{t('language_species_names')}</Text>
          <LanguageSelect
            value={language}
            onChange={(code) => {
              markSpeciesLanguageUserChosen();
              setLanguage(code);
            }}
            testID="welcome.language"
          />
          {failed && <Text style={styles.text}>{t('onb_error')}</Text>}
          {busy ? (
            <ActivityIndicator color={colors.primary[500]} />
          ) : (
            <Primary label={t('onb_next')} onPress={() => void startQuestions()} disabled={!country?.code} testID="welcome.questions" />
          )}
          <Quiet label={t('onb_skip')} onPress={skip} testID="welcome.skip" />
        </>
      )}
      {step === 'quiz' && (
        <>
          <Block
            key={block}
            level={blockLevel}
            playerToken={playerToken}
            onDone={blockDone}
            // Leaves room for "Skip" under the quiz and the safe areas around it.
            stageHeight={stageHeight((insets.top + insets.bottom + 48 + 52) / 2)}
          />
          <Quiet label={t('onb_skip')} onPress={skip} testID="welcome.skip" />
        </>
      )}
      {step === 'between' && (
        <>
          <Text style={styles.title}>{t(betweenKey)}</Text>
          <Primary label={t('continue')} testID="welcome.continue" onPress={() => {
            setBlock(2);
            setStep('quiz');
          }} />
        </>
      )}
      {step === 'verdict' && (
        <>
          <Text style={styles.title}>{t('onb_verdict', { level: t(verdict) })}</Text>
          <Text style={styles.text}>{t('onb_verdict_set')}</Text>
          {choosing && (
            <View style={styles.levels}>
              {PLAY_LEVEL_ORDER.map((level) => (
                <TouchableOpacity
                  key={level}
                  style={[styles.levelChip, level === verdict && styles.levelChipOn]}
                  onPress={() => {
                    void trackFeature('/onboarding/level-changed', { from: verdict, to: level });
                    saveLevel(level);
                    setChoosing(false);
                  }}
                  testID={`welcome.level.${level}`}
                  accessibilityRole="button"
                >
                  <Text style={level === verdict ? styles.primaryText : styles.chipText}>{t(level)}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
          <Primary label={t('continue')} onPress={() => setStep('next')} testID="welcome.verdictContinue" />
          <Quiet label={t('onb_change')} onPress={() => setChoosing((v) => !v)} testID="welcome.changeLevel" />
        </>
      )}
      {step === 'next' && (
        <>
          <Text style={styles.title}>{t('onb_what_now')}</Text>
          <Primary
            label={t('onb_another_quiz')}
            testID="welcome.anotherQuiz"
            onPress={() => go('quiz', 'Start', { country: country?.code, level: verdict })}
          />
          <Text style={styles.hint}>{t('onb_quiz_hint')}</Text>
          <Text style={styles.progress}>{t('onb_other_ways')}</Text>
          {others.map((item) => (
            <TouchableOpacity
              key={item.choice}
              style={styles.outline}
              onPress={() => go(item.choice, item.screen)}
              testID={`welcome.${item.choice}`}
              accessibilityRole="button"
            >
              <Text style={styles.chipText}>{item.label}</Text>
              <Text style={styles.hint}>{t(`onb_${item.choice}_hint`)}</Text>
            </TouchableOpacity>
          ))}
          <Quiet label={t('onb_home')} onPress={() => go('home')} testID="welcome.home" />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  content: { paddingHorizontal: 24, gap: 16 },
  contentTablet: { paddingHorizontal: TABLET_PAGE_PADDING },
  block: { gap: 16 },
  // Room for the right-or-wrong line and Continue, so the photo keeps its size.
  resultSlot: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 },
  mascot: { width: 140, height: 140, alignSelf: 'center' },
  title: { fontSize: 26, fontWeight: '700', color: colors.primary[800], textAlign: 'center' },
  text: { fontSize: 16, color: colors.primary[700], textAlign: 'center' },
  progress: { fontSize: 15, fontWeight: '700', color: colors.primary[700], textAlign: 'center' },
  photo: { width: '100%', height: 280 },
  primary: { backgroundColor: colors.primary[500], borderRadius: 999, paddingVertical: 16, paddingHorizontal: 20, alignItems: 'center' },
  primaryText: { color: '#fff', fontSize: 17, fontWeight: '600', textAlign: 'center' },
  disabled: { opacity: 0.5 },
  quiet: { alignItems: 'center', paddingVertical: 8 },
  quietText: { color: colors.primary[600], fontSize: 15, textDecorationLine: 'underline' },
  option: { backgroundColor: colors.primary[500], borderRadius: 10, paddingVertical: 14, paddingHorizontal: 16 },
  optionCorrect: { backgroundColor: '#2f855a' },
  optionWrong: { backgroundColor: '#c53030' },
  outline: { borderWidth: 1, borderColor: colors.primary[400], borderRadius: 16, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', gap: 4 },
  chipText: { color: colors.primary[700], fontSize: 16, fontWeight: '600', textAlign: 'center' },
  hint: { color: colors.primary[600], fontSize: 14, textAlign: 'center' },
  label: { fontSize: 16, fontWeight: '600', color: colors.primary[800], marginBottom: -8 },
  levels: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  levelChip: { borderWidth: 1, borderColor: colors.primary[400], borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14 },
  levelChipOn: { backgroundColor: colors.primary[500], borderColor: colors.primary[500] },
});
