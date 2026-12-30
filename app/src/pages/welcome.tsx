import { Box, Button, Flex, Heading, Image, SimpleGrid, Text } from '@chakra-ui/react';
import { useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { useNavigate } from 'react-router-dom';
import { apiUrl } from '../api/baseUrl';
import { getChallengeQuestion, submitChallengeAnswer } from '../api/birdrJourney';
import { clientInfoHeaders, clientInfoPayload } from '../api/clientInfo';
import { authService } from '../api/services/auth.service';
import { COURSE_LOCALES } from '../api/course';
import { TRIP_LOCALES } from '../api/trip';
import { postQuestionMediaReady } from '../api/question-media-ready';
import { trackFeature } from '../analytics/usage';
import { QuestionLoadingFeather } from '../components/question-loading-feather';
import SelectCountry from '../components/select-country';
import SelectLanguage from '../components/select-language';
import AppContext, { Question, Species } from '../core/app-context';
import {
  BLOCK_LENGTH,
  FIRST_BLOCK_LEVEL,
  generatedPlayerName,
  markOnboardingSeen,
  secondBlockLevel,
  verdictLevel,
} from '../core/placement';
import {
  PLAY_LEVEL_ORDER,
  settingsFromPlayLevel,
  type PlayLevel,
} from '../core/play-level';
import { currentPlayMediaItem } from '../core/question-media-index';
import { speciesLanguageFromAppLocale } from '../i18n/app-locales';
import { playPreviewSrc } from '../utils/play-image-url';

type Step = 'welcome' | 'setup' | 'quiz' | 'between' | 'verdict' | 'next';


async function postJson(path: string, body: unknown, authorization?: string) {
  const response = await fetch(apiUrl(path), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...clientInfoHeaders(),
      ...(authorization ? { Authorization: authorization } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${path} failed (${response.status})`);
  return response.json();
}

async function ensurePlayerToken(language: string): Promise<string> {
  const stored = localStorage.getItem('player-token');
  if (stored) return stored;
  // A signed-in visitor's new player belongs to their account.
  const access = authService.getAccessToken();
  const player = await postJson(
    '/api/player/',
    { name: generatedPlayerName(), language },
    access ? `Bearer ${access}` : undefined,
  );
  localStorage.setItem('player-token', player.token);
  return player.token;
}

function Screen({ children }: { children: ReactNode }) {
  return (
    <Flex direction="column" gap={4} maxW="480px" w="full" mx="auto" px={4} py={8} textAlign="center">
      {children}
    </Flex>
  );
}

function Primary({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <Button colorPalette="primary" size="xl" borderRadius="full" whiteSpace="normal" height="auto" py={4}
      onClick={onClick} disabled={disabled}>
      {children}
    </Button>
  );
}

function Quiet({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <Button variant="ghost" colorPalette="primary" size="sm" textDecoration="underline" onClick={onClick}>
      {children}
    </Button>
  );
}

/** Four questions of one level; calls onDone with the number answered correctly. */
function Block({
  level,
  playerToken,
  onDone,
}: {
  level: PlayLevel;
  playerToken: string;
  onDone: (score: number) => void;
}) {
  const { country, language } = useContext(AppContext);
  const [gameToken, setGameToken] = useState('');
  const [question, setQuestion] = useState<Question | null>(null);
  const [answered, setAnswered] = useState(0);
  const [ready, setReady] = useState(false);
  const [picked, setPicked] = useState<{ answer: number; correct: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const score = useRef(0);
  const started = useRef(-1);
  const [feedback, setFeedback] = useState<{ correct: boolean; name: string } | null>(null);

  const loadQuestion = useCallback(
    async (token: string) => {
      const next = await getChallengeQuestion(token, playerToken, { cacheBust: true });
      if (!next) throw new Error('No question');
      setReady(false);
      setPicked(null);
      setFeedback(null);
      setQuestion(next);
    },
    [playerToken],
  );

  // Once per attempt, also under React's double-run of effects.
  useEffect(() => {
    if (started.current === attempt) return;
    started.current = attempt;
    (async () => {
      let token = gameToken;
      if (!token) {
        const game = await postJson(
          '/api/games/',
          {
            country: country?.code,
            language,
            ...settingsFromPlayLevel(level),
            length: BLOCK_LENGTH,
            media: 'images',
            multiplayer: false,
            game_type: 'placement',
            ...clientInfoPayload(),
          },
          `Token ${playerToken}`,
        );
        token = game.token;
        setGameToken(token);
      }
      await loadQuestion(token);
    })().catch(() => setFailed(true));
  }, [attempt, gameToken, country?.code, language, level, playerToken, loadQuestion]);

  const retry = () => {
    setFailed(false);
    setQuestion(null);
    setAttempt((n) => n + 1);
  };

  const imageReady = () => {
    setReady(true);
    if (question?.id) postQuestionMediaReady(question.id, playerToken).catch(() => {});
  };

  const answer = async (option: Species) => {
    if (!question || picked || !ready) return;
    setPicked({ answer: option.id, correct: 0 });
    try {
      const result = await submitChallengeAnswer(
        { question_id: question.id, answer_id: option.id, player_token: playerToken },
        playerToken,
      );
      if (result.correct) score.current += 1;
      setPicked({ answer: option.id, correct: result.species?.id ?? 0 });
      setFeedback({
        correct: !!result.correct,
        name: result.species?.name_translated || result.species?.name || '',
      });
    } catch {
      setFailed(true);
    }
  };

  /** The player decides when to move on, so there is time to look at the right answer. */
  const next = () => {
    const done = answered + 1;
    setAnswered(done);
    if (done >= BLOCK_LENGTH) onDone(score.current);
    else loadQuestion(gameToken).catch(() => setFailed(true));
  };

  if (failed) {
    return (
      <Screen>
        <Text><FormattedMessage id="onb_error" defaultMessage="Something went wrong." /></Text>
        <Primary onClick={retry}><FormattedMessage id="onb_retry" defaultMessage="Try again" /></Primary>
      </Screen>
    );
  }
  if (!question) return <QuestionLoadingFeather />;

  const image = currentPlayMediaItem(question.images, question);

  return (
    <Screen>
      <Text fontWeight="700" color="primary.700">
        <FormattedMessage
          id="onb_question"
          defaultMessage="Question {n} of {total}"
          values={{ n: Math.min(answered + 1, BLOCK_LENGTH), total: BLOCK_LENGTH }}
        />
      </Text>
      {image ? (
        <Image
          key={question.id}
          src={playPreviewSrc(image.url)}
          alt=""
          w="full"
          h="300px"
          objectFit="contain"
          onLoad={imageReady}
          onError={imageReady}
        />
      ) : null}
      <SimpleGrid columns={1} gap={2}>
        {(question.options ?? []).map((option) => (
          <Button
            key={option.id}
            size="lg"
            whiteSpace="normal"
            height="auto"
            py={3}
            colorPalette={
              picked?.correct === option.id ? 'green' : picked?.correct && picked.answer === option.id ? 'red' : 'primary'
            }
            disabled={!ready}
            onClick={() => void answer(option)}
          >
            {/* Names in the language picked here, not that of an earlier game. */}
            {option.name_translated || option.name}
          </Button>
        ))}
      </SimpleGrid>
      {feedback ? (
        <>
          <Text fontWeight="700" aria-live="polite">
            {feedback.correct ? (
              <FormattedMessage id="correct" defaultMessage="Correct" />
            ) : (
              <>
                <FormattedMessage id="incorrect" defaultMessage="Incorrect" />: {feedback.name}
              </>
            )}
          </Text>
          <Primary onClick={next}>
            <FormattedMessage id="continue" defaultMessage="Continue" />
          </Primary>
        </>
      ) : null}
    </Screen>
  );
}

export default function WelcomePage() {
  const navigate = useNavigate();
  const intl = useIntl();
  const { country, setCountry, language, appLanguage, applySpeciesLanguage, setPlayLevel, rememberPlayLevel } =
    useContext(AppContext);
  const [step, setStep] = useState<Step>('welcome');
  const [playerToken, setPlayerToken] = useState('');
  const [blockLevel, setBlockLevel] = useState<PlayLevel>(FIRST_BLOCK_LEVEL);
  const [block, setBlock] = useState(1);
  const [verdict, setVerdict] = useState<PlayLevel>('beginner');
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    markOnboardingSeen();
    trackFeature('/onboarding/shown');
  }, []);

  // Without a location guess, take the region of the browser language ("en-GB" is GB),
  // so neither the questions nor the start form open with an empty country.
  const guessCountry = () => {
    const region = navigator.language?.split('-')[1]?.toUpperCase();
    if (!country?.code && region?.length === 2) setCountry?.({ code: region, name: region });
  };

  const toApp = () => {
    trackFeature('/onboarding/skipped', { step });
    guessCountry();
    navigate('/play', { replace: true });
  };

  const openSetup = () => {
    // Guess the bird-name language from the app language, unless one was picked before.
    // Someone who already played (opened from the menu) keeps their names.
    if (!localStorage.getItem('birdr-language') && !localStorage.getItem('player-token')) {
      applySpeciesLanguage?.(speciesLanguageFromAppLocale(appLanguage));
    }
    guessCountry();
    trackFeature('/onboarding/started');
    setStep('setup');
  };

  const startQuestions = async () => {
    setBusy(true);
    setFailed(false);
    try {
      setPlayerToken(await ensurePlayerToken(language || 'en'));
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
    rememberPlayLevel?.(level);
  };

  const blockDone = (score: number) => {
    trackFeature(`/onboarding/block-${block}`, { score, level: blockLevel });
    if (block === 1) {
      setBlockLevel(secondBlockLevel(score));
      setStep('between');
      return;
    }
    saveLevel(verdictLevel(blockLevel, score));
    setStep('verdict');
  };

  const levelName = (level: PlayLevel) =>
    intl.formatMessage({ id: level, defaultMessage: level.charAt(0).toUpperCase() + level.slice(1) });

  if (step === 'welcome') {
    return (
      <Screen>
        <Image src="/images/birdr-logo.png" alt="Motmot" boxSize="140px" objectFit="contain" mx="auto" />
        <Heading size="2xl" color="primary.800">
          <FormattedMessage id="onb_title" defaultMessage="Let's see what level fits you" />
        </Heading>
        <Text color="primary.700">
          <FormattedMessage id="onb_subtitle" defaultMessage="8 short questions. We start easy." />
        </Text>
        <Primary onClick={openSetup}><FormattedMessage id="onb_start" defaultMessage="Start" /></Primary>
        <Quiet onClick={toApp}><FormattedMessage id="onb_skip" defaultMessage="Just take me to the app" /></Quiet>
      </Screen>
    );
  }

  if (step === 'setup') {
    return (
      <Screen>
        <Heading size="xl" color="primary.800">
          <FormattedMessage id="onb_setup_title" defaultMessage="Which birds?" />
        </Heading>
        <Box textAlign="left">
          <SelectCountry />
          <Box mt={4}><SelectLanguage /></Box>
        </Box>
        {failed ? (
          <Text color="red.600"><FormattedMessage id="onb_error" defaultMessage="Something went wrong." /></Text>
        ) : null}
        <Primary onClick={() => void startQuestions()} disabled={!country?.code || busy}>
          <FormattedMessage id="onb_next" defaultMessage="Start the questions" />
        </Primary>
        <Quiet onClick={toApp}><FormattedMessage id="onb_skip" defaultMessage="Just take me to the app" /></Quiet>
      </Screen>
    );
  }

  if (step === 'quiz') {
    return (
      <>
        <Block key={block} level={blockLevel} playerToken={playerToken} onDone={blockDone} />
        <Flex justify="center" pb={6}>
          <Quiet onClick={toApp}><FormattedMessage id="onb_skip" defaultMessage="Just take me to the app" /></Quiet>
        </Flex>
      </>
    );
  }

  if (step === 'between') {
    const id = blockLevel === 'advanced' ? 'onb_between_up' : blockLevel === 'novice' ? 'onb_between_mid' : 'onb_between_same';
    const fallback =
      blockLevel === 'advanced'
        ? "This seems too easy for you. Let's step it up."
        : blockLevel === 'novice'
          ? 'Nicely done. A bit harder now.'
          : 'Good start. Four more.';
    return (
      <Screen>
        <Heading size="xl" color="primary.800"><FormattedMessage id={id} defaultMessage={fallback} /></Heading>
        <Primary onClick={() => { setBlock(2); setStep('quiz'); }}>
          <FormattedMessage id="continue" defaultMessage="Continue" />
        </Primary>
      </Screen>
    );
  }

  if (step === 'verdict') {
    return (
      <Screen>
        <Heading size="2xl" color="primary.800">
          <FormattedMessage id="onb_verdict" defaultMessage="Your level is {level}" values={{ level: levelName(verdict) }} />
        </Heading>
        <Text color="primary.700">
          <FormattedMessage id="onb_verdict_set" defaultMessage="I've set it as your default." />
        </Text>
        {choosing ? (
          <Flex wrap="wrap" gap={2} justify="center">
            {PLAY_LEVEL_ORDER.map((level) => (
              <Button
                key={level}
                size="sm"
                colorPalette="primary"
                variant={level === verdict ? 'solid' : 'outline'}
                onClick={() => {
                  trackFeature('/onboarding/level-changed', { from: verdict, to: level });
                  saveLevel(level);
                  setChoosing(false);
                }}
              >
                {levelName(level)}
              </Button>
            ))}
          </Flex>
        ) : null}
        <Primary onClick={() => setStep('next')}><FormattedMessage id="continue" defaultMessage="Continue" /></Primary>
        <Quiet onClick={() => setChoosing((v) => !v)}><FormattedMessage id="onb_change" defaultMessage="Change level" /></Quiet>
      </Screen>
    );
  }

  const go = (path: string, choice: string) => {
    trackFeature('/onboarding/next', { choice });
    navigate(path, { replace: true });
  };
  const locale = appLanguage || 'en';
  const others = [
    ...(country?.code === 'NL' && COURSE_LOCALES.includes(locale)
      ? [{ choice: 'course', path: '/course', id: 'course_title', text: 'Beginners course', hint: 'One short lesson a week, for beginners' }]
      : []),
    { choice: 'journey', path: '/journey/intro', id: 'country_challenge', text: 'Country challenge', hint: 'Levels for your country, from easy to hard' },
    { choice: 'survival', path: '/survival', id: 'survival', text: 'Survival', hint: 'Keep going until your first mistake' },
    { choice: 'league', path: `/league/${country?.code}`, id: 'onb_league', text: 'National league', hint: 'One daily quiz for your whole country, with a ranking. Sign-in needed' },
    ...(TRIP_LOCALES.includes(locale)
      ? [{ choice: 'trip', path: '/trips', id: 'onb_trip', text: 'Going abroad? Trip prep', hint: 'Learn the birds of a country before you go' }]
      : []),
  ];

  return (
    <Screen>
      <Heading size="xl" color="primary.800">
        <FormattedMessage id="onb_what_now" defaultMessage="So, what now?" />
      </Heading>
      <Primary onClick={() => go(`/start?country=${country?.code}&level=${verdict}`, 'quiz')}>
        <FormattedMessage id="onb_another_quiz" defaultMessage="Another quiz" />
      </Primary>
      <Text fontSize="sm" color="primary.600" mt={-2}>
        <FormattedMessage id="onb_quiz_hint" defaultMessage="Bird photos at your level" />
      </Text>
      <Text fontWeight="700" color="primary.700" mt={2}>
        <FormattedMessage id="onb_other_ways" defaultMessage="Other ways to play" />
      </Text>
      {others.map((item) => (
        <Button key={item.choice} variant="outline" colorPalette="primary" whiteSpace="normal" height="auto" py={3}
          display="block" borderRadius="xl" onClick={() => go(item.path, item.choice)}>
          <Box fontWeight="700">
            <FormattedMessage id={item.id} defaultMessage={item.text} />
          </Box>
          <Box fontSize="sm" fontWeight="400" mt={1}>
            <FormattedMessage id={`onb_${item.choice}_hint`} defaultMessage={item.hint} />
          </Box>
        </Button>
      ))}
      <Quiet onClick={() => go('/play', 'home')}>
        <FormattedMessage id="onb_home" defaultMessage="Go to the home page" />
      </Quiet>
    </Screen>
  );
}
