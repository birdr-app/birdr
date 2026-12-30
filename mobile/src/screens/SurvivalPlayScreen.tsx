import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { useRoute, useNavigation, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import FontAwesome5 from '@expo/vector-icons/FontAwesome5';
import {
  getChallengeQuestion,
  submitChallengeAnswer,
  type ChallengeQuestion,
  type QuestionOption,
} from '../api/challenge';
import { postQuestionMediaReady, postQuestionNextMedia } from '../api/games';
import { FlagMediaModal, FlagMediaLink, type FlagMediaInfo } from '../components/FlagMediaModal';
import { apiUrl } from '../api/config';
import { colors } from '../theme';
import { answersEnabledForMedia } from '../game/mediaAnswerGate';
import { mediaArrayLengthForQuestion, mediaSlotIndexFromQuestion } from '../utils/questionMediaIndex';
import { prefetchQuestionPlayMedia } from '../utils/prefetchPlayMedia';
import { playPreviewSrc } from '../utils/playImageUrl';
import {
  AnswerFeedback,
  normalizeSpeciesFrequency,
  normalizeChecklistAdded,
  normalizeChecklistMissed,
} from '../components/AnswerFeedback';
import { SpeciesViewButton } from '../components/SpeciesViewButton';
import { ComparisonButton } from '../components/ComparisonButton';
import { SpeciesMediaModal, type SpeciesMediaData } from '../components/SpeciesMediaModal';
import { QuestionMediaView } from '../components/QuestionMediaView';
import { QuestionLoadingFeather } from '../components/QuestionLoadingFeather';
import { SpeedChallengeTimer } from '../components/SpeedChallengeTimer';
import { SurvivalMilestone, type SurvivalMilestoneKind } from '../components/SurvivalMilestone';
import { isStalePlayQuestion } from '../game/applyIncomingQuestion';
import { useResumeResync } from '../hooks/useResumeResync';
import { PlayReloadButton } from '../components/PlayReloadButton';
import { questionMediaBlockHeight, questionMediaStageHeight } from '../constants/questionMediaLayout';
import { AnswerGrid, MediaSlot, StageFooter, tabletAnswerStyle, useTabletStage } from '../components/PlayStage';
import { TABLET_PAGE_PADDING } from '../lib/tabletLayout';
import { useTranslation } from '../i18n/TranslationContext';
import type { SurvivalPlayParams } from '../hooks/useStartSurvival';

const SURVIVAL_SECONDS = 15;
/** Pause after a correct answer before the next question; longer while a celebration plays. */
const NEXT_DELAY_MS = 1100;
const NEXT_DELAY_CELEBRATION_MS = 2200;
const NEXT_DELAY_RECORD_MS = 3200;

function displayName(s: QuestionOption, lang: string): string {
  if (lang === 'la') return s.name_latin || s.name || '';
  if (s.name_translated) return s.name_translated;
  if (lang === 'nl' && s.name_nl) return s.name_nl;
  return s.name || s.name_latin || '';
}

type FeedbackState = {
  correct: boolean;
  species_frequency?: string | null;
  checklist_added?: boolean;
  checklist_missed?: boolean;
};

export function SurvivalPlayScreen() {
  const { t } = useTranslation();
  const route = useRoute<RouteProp<{ SurvivalPlay: SurvivalPlayParams }, 'SurvivalPlay'>>();
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>();
  const { gameToken, playerToken, countryCode, language, countryRecord, personalBest } = route.params ?? ({} as SurvivalPlayParams);
  const lang = language || 'en';

  const [question, setQuestion] = useState<ChallengeQuestion | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [advancing, setAdvancing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [answerResult, setAnswerResult] = useState<{
    correct: boolean;
    userAnswer: QuestionOption | null;
    correctSpecies: QuestionOption | null;
  } | null>(null);
  const [mediaReady, setMediaReady] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [mediaIndex, setMediaIndex] = useState<number | null>(null);
  const [timerExpired, setTimerExpired] = useState(false);
  const [streak, setStreak] = useState(0);
  const [runOver, setRunOver] = useState(false);
  const [flagModalVisible, setFlagModalVisible] = useState(false);
  const [flagMediaInfo, setFlagMediaInfo] = useState<FlagMediaInfo | null>(null);
  const [mediaSpecies, setMediaSpecies] = useState<SpeciesMediaData | null>(null);
  // Bumped when a reported photo is replaced: the new photo gets the full time again.
  const [photoSwaps, setPhotoSwaps] = useState(0);
  const [milestone, setMilestone] = useState<{ id: number; kind: SurvivalMilestoneKind; streak: number } | null>(null);

  const submittingRef = useRef(false);
  const questionRef = useRef<ChallengeQuestion | null>(null);
  questionRef.current = question;
  const pbCelebratedRef = useRef(false);
  const recordCelebratedRef = useRef(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const navigatedRef = useRef(false);

  useEffect(
    () => () => {
      timersRef.current.forEach(clearTimeout);
    },
    [],
  );

  const schedule = useCallback((fn: () => void, ms: number) => {
    timersRef.current.push(setTimeout(fn, ms));
  }, []);

  const goResult = useCallback(() => {
    if (navigatedRef.current || !gameToken) return;
    navigatedRef.current = true;
    navigation.replace('SurvivalResult', { gameToken, playerToken, countryCode, language: lang });
  }, [navigation, gameToken, playerToken, countryCode, lang]);

  /** Reads the current question from the server. Resolves false when the request failed. */
  const fetchQuestion = useCallback(async (): Promise<boolean> => {
    if (!gameToken) return true;
    setLoadError(null);
    try {
      const q = await getChallengeQuestion(gameToken, playerToken, { cacheBust: true });
      if (!q) {
        // The run already ended server-side.
        goResult();
        return true;
      }
      if (isStalePlayQuestion(questionRef.current, q)) return true;
      prefetchQuestionPlayMedia(q, 'images');
      setFeedback(null);
      setShowFeedback(false);
      setAnswerResult(null);
      setQuestion(q);
      return true;
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : t('error_loading_question'));
      return false;
    } finally {
      setLoading(false);
      setAdvancing(false);
    }
  }, [gameToken, playerToken, goResult, t]);

  /** After a correct answer: fetch the next question, retrying a couple of times on a flaky connection. */
  const advance = useCallback(async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (await fetchQuestion()) return;
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }, [fetchQuestion]);

  const [resyncing, setResyncing] = useState(false);
  /**
   * Re-read the server state: after the app was away, or when the player taps reload. A pending
   * "next question" timer or request may never have finished, leaving a locked answer screen.
   */
  const resync = useCallback(async () => {
    if (resyncing || runOver || navigatedRef.current) return;
    setResyncing(true);
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    try {
      await fetchQuestion();
      // A lost answer request leaves the buttons locked; the server has moved on or is waiting.
      submittingRef.current = false;
      setSubmitting(false);
    } finally {
      setResyncing(false);
    }
  }, [resyncing, runOver, fetchQuestion]);

  useResumeResync(() => void resync(), !!gameToken && !!playerToken);

  useEffect(() => {
    void fetchQuestion();
  }, [fetchQuestion]);

  useEffect(() => {
    if (question) {
      setMediaIndex(mediaSlotIndexFromQuestion(question, mediaArrayLengthForQuestion(question, 'images')));
    }
    setMediaReady(false);
    setImageError(null);
    setTimerExpired(false);
    submittingRef.current = false;
  }, [question?.id]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: t('survival'),
      headerRight: () =>
        question && !runOver ? (
          <PlayReloadButton
            onPress={() => void resync()}
            busy={resyncing}
            label={t('refresh')}
            testID="survivalPlay.reload"
          />
        ) : null,
    });
  }, [navigation, t, question, runOver, resync, resyncing]);

  const celebrate = useCallback((newStreak: number): number => {
    const beatsRecord = countryRecord != null && countryRecord > 0 && newStreak > countryRecord;
    if (beatsRecord && !recordCelebratedRef.current) {
      recordCelebratedRef.current = true;
      // Beating the country record also beats any personal best, so skip that smaller party.
      pbCelebratedRef.current = true;
      setMilestone({ id: Date.now(), kind: 'country_record', streak: newStreak });
      return NEXT_DELAY_RECORD_MS;
    }
    if (personalBest > 0 && newStreak > personalBest && !pbCelebratedRef.current) {
      pbCelebratedRef.current = true;
      setMilestone({ id: Date.now(), kind: 'personal_best', streak: newStreak });
      return NEXT_DELAY_CELEBRATION_MS;
    }
    if (newStreak % 5 === 0) {
      setMilestone({ id: Date.now(), kind: 'streak', streak: newStreak });
      return NEXT_DELAY_CELEBRATION_MS;
    }
    return NEXT_DELAY_MS;
  }, [countryRecord, personalBest]);

  const giveAnswer = async (option?: QuestionOption, timedOut = false) => {
    if (!question || !playerToken || submittingRef.current || feedback || runOver) return;
    if (!timedOut && timerExpired) return;
    submittingRef.current = true;
    setSubmitting(true);
    if (timedOut) setTimerExpired(true);
    try {
      const response = await submitChallengeAnswer(
        timedOut
          ? { question_id: question.id, player_token: playerToken, timed_out: true }
          : { question_id: question.id, answer_id: option!.id, player_token: playerToken },
        playerToken,
      );
      const correct = !timedOut && (response?.correct ?? false);
      setFeedback({
        correct,
        species_frequency: typeof response?.species_frequency === 'string' ? response.species_frequency : null,
        checklist_added: normalizeChecklistAdded(response?.checklist_added),
        checklist_missed: normalizeChecklistMissed(response?.checklist_missed),
      });
      setShowFeedback(true);
      setAnswerResult({
        correct,
        userAnswer: (response?.answer as QuestionOption | undefined) ?? option ?? null,
        correctSpecies: (response?.species as QuestionOption | undefined) ?? null,
      });
      if (correct) {
        const next = streak + 1;
        setStreak(next);
        const delay = celebrate(next);
        schedule(() => {
          setAdvancing(true);
          void advance();
        }, delay);
      } else {
        // Stay on the answer so the player can study it; Continue opens the result.
        setRunOver(true);
      }
    } catch {
      // Without a confirmed answer the run can't continue; the result screen reads the server state.
      setRunOver(true);
      schedule(goResult, 400);
    } finally {
      setSubmitting(false);
      submittingRef.current = false;
    }
  };

  const onMediaReady = useCallback(() => {
    setMediaReady(true);
    const id = questionRef.current?.id;
    if (id && playerToken) postQuestionMediaReady(id, playerToken).catch(() => {});
  }, [playerToken]);

  /** Report the photo; on success swap in another photo of the same bird (like Country Challenge). */
  const openFlagModal = useCallback(() => {
    const q = questionRef.current;
    if (!q) return;
    const length = mediaArrayLengthForQuestion(q, 'images');
    const idx = mediaSlotIndexFromQuestion({ number: mediaIndex ?? q.number ?? 0 }, length);
    const item = q.images?.[idx] as { id?: number; url: string; link?: string; contributor?: string } | undefined;
    if (!item?.id) return;
    setFlagMediaInfo({ id: item.id, type: 'image', url: item.url, link: item.link, contributor: item.contributor, index: idx });
    setFlagModalVisible(true);
  }, [mediaIndex]);

  const onFlagSuccess = useCallback(async () => {
    const q = questionRef.current;
    const excludedId = flagMediaInfo?.id;
    setFlagModalVisible(false);
    setFlagMediaInfo(null);
    if (!q?.id || !playerToken) return;
    try {
      const patch = await postQuestionNextMedia(q.id, playerToken, excludedId);
      setQuestion((current) => (current && current.id === q.id ? { ...current, ...patch } : current));
      setMediaIndex(0);
      setImageError(null);
      setMediaReady(false);
      setPhotoSwaps((n) => n + 1);
    } catch {
      // No other photo for this bird: keep the current one.
    }
  }, [flagMediaInfo?.id, playerToken]);

  const { tablet, width: screenWidth, onViewportLayout, stageHeight } = useTabletStage();
  const mediaStageHeight = questionMediaStageHeight('images');
  const mediaBlockHeight = questionMediaBlockHeight('images');

  if (!gameToken || !playerToken) {
    return (
      <View style={styles.centered}>
        <Text style={styles.muted}>{t('error_loading_question')}</Text>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.link}>{t('back')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (loading && !question) {
    return (
      <View style={styles.centered} testID="survivalPlay.loading">
        <ActivityIndicator size="large" color={colors.primary[500]} />
        <Text style={styles.muted}>{t('loading_question')}</Text>
      </View>
    );
  }

  if (!question) {
    return (
      <View style={styles.centered}>
        <Text style={styles.muted}>{loadError ?? t('error_loading_question')}</Text>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => {
            setLoading(true);
            void fetchQuestion();
          }}
          testID="survivalPlay.retry"
        >
          <Text style={styles.primaryButtonText}>{t('retry')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const mediaLength = mediaArrayLengthForQuestion(question, 'images');
  const currentMediaIdx = mediaSlotIndexFromQuestion({ number: mediaIndex ?? question.number ?? 0 }, mediaLength);
  const image = question.images?.[currentMediaIdx];
  const imageUri = image?.url ? playPreviewSrc(image.url.startsWith('http') ? image.url : apiUrl(image.url)) : null;
  const answersEnabled = answersEnabledForMedia('images', mediaReady);
  const optionsLocked = submitting || feedback !== null || timerExpired || !answersEnabled || runOver;
  const options = question.options ?? [];
  const recordToBeat = countryRecord ?? 0;
  const comparison =
    answerResult && !answerResult.correct && answerResult.correctSpecies && answerResult.userAnswer ? (
      <ComparisonButton
        species1Id={answerResult.correctSpecies.id}
        species2Id={answerResult.userAnswer.id}
        species1Name={displayName(answerResult.correctSpecies, lang)}
        species2Name={displayName(answerResult.userAnswer, lang)}
      />
    ) : null;
  const flagLink = !runOver && !advancing ? <FlagMediaLink onPress={openFlagModal} label={t('this_seems_wrong')} /> : null;

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.content, tablet && styles.contentTablet]}
        onLayout={onViewportLayout}
        testID="survivalPlay.screen"
      >
        <View style={tablet && { minHeight: stageHeight() }}>
        <View style={styles.statsRow}>
          <View style={styles.streakPill} accessibilityLabel={t('survival_streak_a11y', { count: streak })}>
            <FontAwesome5 name="fire" solid size={18} color={colors.primary[50]} />
            <Text style={styles.streakText} testID="survivalPlay.streak">{streak}</Text>
          </View>
          <View style={styles.statsRight}>
            <Text style={styles.statText}>{t('survival_best_short', { count: Math.max(personalBest, streak) })}</Text>
            <Text style={styles.statText}>
              {t('survival_record_short', { count: Math.max(recordToBeat, streak) })}
            </Text>
          </View>
        </View>

        <MediaSlot fill={tablet} style={[styles.mediaWrap, !tablet && { minHeight: mediaBlockHeight }]}>
          {(slotHeight) => advancing ? (
            <QuestionLoadingFeather height={slotHeight ?? mediaStageHeight} testID="survivalPlay.advancingLoader" />
          ) : (
            <QuestionMediaView
              mediaType="images"
              imageUri={imageUri}
              imageMedia={image}
              imageError={imageError}
              onImageError={setImageError}
              onImageRetry={() => {
                setImageError(null);
                setMediaReady(false);
              }}
              onImageAdvance={() => {
                setImageError(null);
                setMediaReady(false);
                const idx = mediaIndex ?? question.number ?? 0;
                setMediaIndex(idx >= mediaLength - 1 ? 0 : idx + 1);
              }}
              imageFailedLabel={t('image_failed_to_load')}
              reloadImageLabel={t('retry')}
              nextImageLabel={t('next_image')}
              showNextImageButton={mediaLength > 1}
              expandImageLabel={t('expand_image_fullscreen_label')}
              expandImageHint={t('expand_image_fullscreen_hint')}
              closeFullScreenLabel={t('close')}
              onFlagPress={runOver ? undefined : openFlagModal}
              flagLabel={t('this_seems_wrong')}
              imageHeight={slotHeight}
              videoHeight={slotHeight}
              onMediaReady={onMediaReady}
              feedbackOverlay={
                showFeedback && feedback !== null ? (
                  <AnswerFeedback
                    correct={feedback.correct}
                    speciesFrequency={normalizeSpeciesFrequency(feedback.species_frequency)}
                    checklistAdded={normalizeChecklistAdded(feedback.checklist_added)}
                    checklistMissed={normalizeChecklistMissed(feedback.checklist_missed)}
                    onAnimationComplete={() => setShowFeedback(false)}
                  />
                ) : undefined
              }
              actionOverlay={
                runOver ? (
                  <TouchableOpacity style={styles.overlayActionButton} onPress={goResult} testID="survivalPlay.viewResult">
                    <Text style={styles.primaryButtonText}>{t('continue')}</Text>
                  </TouchableOpacity>
                ) : undefined
              }
            />
          )}
        </MediaSlot>

        <View style={tablet && styles.timerSlot}>
        {answerResult === null && !advancing ? (
          <SpeedChallengeTimer
            speedSeconds={question.game?.speed_seconds || SURVIVAL_SECONDS}
            active={answersEnabled && !flagModalVisible}
            questionId={question.id}
            resetKey={photoSwaps}
            onExpire={() => void giveAnswer(undefined, true)}
          />
        ) : null}
        </View>

        <View style={styles.optionsSection}>
          <AnswerGrid tablet={tablet} width={screenWidth}>
          {answerResult !== null
            ? options.map((opt) => {
                const isCorrect = opt.id === answerResult.correctSpecies?.id;
                const isWrong = !answerResult.correct && opt.id === answerResult.userAnswer?.id;
                return (
                  <SpeciesViewButton
                    key={opt.id}
                    style={tablet && tabletAnswerStyle}
                    label={displayName(opt, lang)}
                    onPress={() => {
                      // Only after a miss: a correct answer moves on to the next bird within a second.
                      if (!answerResult.correct) setMediaSpecies(opt as SpeciesMediaData);
                    }}
                    viewLabel={answerResult.correct ? '' : undefined}
                    variant={isCorrect ? 'correct' : isWrong ? 'wrong' : 'revealed'}
                    icon={isCorrect ? 'correct' : isWrong ? 'wrong' : undefined}
                    testID={`survivalPlay.option.${opt.id}`}
                    accessibilityLabel={displayName(opt, lang)}
                  />
                );
              })
            : options.map((opt, idx) => (
                <TouchableOpacity
                  key={opt.id}
                  style={[styles.optionButton, tablet && tabletAnswerStyle, optionsLocked && styles.optionButtonDisabled]}
                  onPress={() => void giveAnswer(opt)}
                  disabled={optionsLocked}
                  testID={idx === 0 ? 'survivalPlay.firstOption' : `survivalPlay.option.${opt.id}`}
                  accessibilityLabel={displayName(opt, lang)}
                >
                  <Text style={styles.optionButtonText}>{displayName(opt, lang)}</Text>
                </TouchableOpacity>
              ))}
          </AnswerGrid>
          {!tablet && comparison}
        </View>
        {tablet ? (
          <StageFooter left={flagLink} right={comparison} />
        ) : (
          flagLink
        )}
        </View>
      </ScrollView>
      <SpeciesMediaModal
        visible={!!mediaSpecies}
        onClose={() => setMediaSpecies(null)}
        species={mediaSpecies}
        language={lang}
        playerToken={playerToken}
      />
      <FlagMediaModal
        visible={flagModalVisible}
        onClose={() => {
          setFlagModalVisible(false);
          setFlagMediaInfo(null);
        }}
        media={flagMediaInfo}
        playerToken={playerToken}
        onSuccess={onFlagSuccess}
      />
      <SurvivalMilestone milestone={milestone} onDone={() => setMilestone(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  content: { padding: 24, paddingBottom: 48 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#fff' },
  muted: { fontSize: 14, color: colors.primary[600], marginTop: 8, textAlign: 'center' },
  link: { fontSize: 16, color: colors.primary[500], fontWeight: '600', marginTop: 12 },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 12,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.primary[500],
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  streakText: { fontSize: 22, fontWeight: '800', color: colors.primary[50] },
  statsRight: { alignItems: 'flex-end' },
  statText: { fontSize: 13, fontWeight: '600', color: colors.primary[700] },
  mediaWrap: { marginBottom: 12 },
  overlayActionButton: {
    backgroundColor: colors.primary[500],
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  primaryButton: {
    backgroundColor: colors.primary[500],
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  primaryButtonText: { fontSize: 16, fontWeight: '600', color: colors.primary[50] },
  optionsSection: { marginTop: 8, gap: 10 },
  contentTablet: { padding: TABLET_PAGE_PADDING },
  timerSlot: { minHeight: 42 },
  optionButton: {
    backgroundColor: colors.primary[500],
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  optionButtonDisabled: { opacity: 0.6 },
  optionButtonText: { fontSize: 16, fontWeight: '600', color: colors.primary[50] },
});
