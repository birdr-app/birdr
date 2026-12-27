import { Box, Button, Flex, Heading, Link, SimpleGrid, Text } from '@chakra-ui/react';
import { useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { postTripAnswers, updateTripState, withTravelMonth, type Trip, type TripAnswer, type TripSite, type TripSpecies, type TripUnit } from '../../api/trip';
import { FlagMediaButton } from '../../components/flag-media-button';
import { MediaCredits } from '../../components/media-credits';
import { ZoomablePlayImage } from '../../components/zoomable-play-image';
import { playFullSrc, playPreviewSrc } from '../../utils/play-image-url';
import { ComparisonButton } from '../../components/comparison-button';
import { SpeciesModal } from '../../components/species-modal';
import type { Species, SpeciesImage } from '../../core/app-context';
import { countryCodeToFlag } from '../../api/birdrJourney';
import { BirdrArtImage } from '../../components/birdr-art-image';
import { PASS_SCORE, buildUnitQuiz, focusCodes, makeQuestion, otherPhoto, type TripQuestion } from '../../core/trip-quiz';
import { Page } from '../../shared/components/layout';
import { BoldText, Kicker, StepBar } from '../course/parts';
import { EndemicBadge, TripLoading, TripPhoto, TripThumb, credit } from './parts';
import { TripCelebration } from './celebration';
import { useTripMonth } from './month';
import { useIntl } from 'react-intl';
import { findUnit, nextUnit, tripComplete, useTrip, withPlus, useTripText, type TripData } from './use-trip';

type Step = { kind: 'intro' } | { kind: 'card'; index: number } | { kind: 'quiz' } | { kind: 'done'; asked: number; wrong: number; correct: number; total: number; saved: boolean | null; celebrate: boolean };

/** Right answers on the first try, out of the planned questions of one quiz. */
type QuizScore = { correct: number; total: number };

/** The minimal Species the species modal needs; it loads the photos, videos and sounds itself. */
function tripToSpecies(sp: TripSpecies): Species {
  return {
    id: sp.species_id,
    code: sp.code,
    name: sp.name,
    name_nl: sp.name,
    name_latin: sp.latin,
    name_translated: sp.name,
    tax_order: '',
    tax_family: '',
    tax_family_en: '',
    images: [],
    sounds: [],
    videos: [],
  };
}

/** /trips/:country/units/:slug: introduction, one card per bird, the quiz, the result. */
export function TripUnitPage() {
  const { country: countryParam = '', slug = '' } = useParams();
  const country = countryParam.toUpperCase();
  const data = useTrip(country);
  const travel = useTripMonth(country);
  const { trip: baseTrip, error, reload } = data;
  if (!baseTrip) return <TripLoading error={error} onRetry={reload} />;
  // The first day follows the travel month; wait for it so the quiz does not restart with other birds.
  if (slug === baseTrip.first_day.slug && !travel.ready) return <TripLoading error={error} onRetry={reload} />;
  const trip = withTravelMonth(baseTrip, travel.firstDay);
  const unit = findUnit(trip, slug);
  if (!unit) return <TripLoading error onRetry={reload} />;
  return <UnitFlow key={unit.slug} trip={withPlus(trip)} unit={unit} data={data} travel={travel} />;
}

function UnitFlow({ trip, unit, data, travel }: { trip: Trip; unit: TripUnit; data: TripData; travel: ReturnType<typeof useTripMonth> }) {
  const t = useTripText();
  const { locale } = useIntl();
  const monthName = travel.month ? new Date(2000, travel.month - 1, 1).toLocaleString(locale, { month: 'long' }) : '';
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>({ kind: 'intro' });
  // The birds to learn, fixed when the player leaves the intro: the new ones, or all on request.
  const [focus, setFocus] = useState<string[]>(unit.species);
  const birds = focus.map((c) => trip.species[c]).filter((s): s is TripSpecies => !!s);
  const allBirds = unit.species.map((c) => trip.species[c]).filter((s): s is TripSpecies => !!s);
  const newCodes = focusCodes(unit.species, data.known);
  // The further into the trip, the closer the lookalikes among the answers.
  const difficulty = Math.min(1, data.local.units_done.filter((slug) => slug !== unit.slug).length / Math.max(1, trip.units.length));
  const start = (codes: string[], next: Step) => {
    setFocus(codes);
    go(next);
  };
  const back = () => navigate(unit.slug.startsWith('endemics-') ? `/trips/${trip.country}/endemics` : `/trips/${trip.country}`);
  const go = (next: Step) => {
    setStep(next);
    window.scrollTo({ top: 0 });
  };
  const stepIndex = step.kind === 'intro' ? 0 : step.kind === 'card' ? step.index + 1 : birds.length + 1;

  const finish = async (answers: TripAnswer[], rightCodes: string[], wrongCodes: string[], score: QuizScore) => {
    const local = updateTripState(trip.country, (s) => ({
      ...s,
      units_done: Array.from(new Set([...s.units_done, unit.slug])),
      cards_seen: Array.from(new Set([...s.cards_seen, ...unit.species])),
      right: Array.from(new Set([...s.right, ...rightCodes])),
      // Shaky: wrong at least once this time. A clean answer later takes it off the list.
      shaky: Array.from(new Set([...s.shaky.filter((c) => !rightCodes.includes(c) || wrongCodes.includes(c)), ...wrongCodes])),
    }));
    data.setLocal(local);
    // The trip is finished by this unit: celebrate, then offer the regular game.
    const knownNow = new Set(Array.from(data.known).concat(rightCodes));
    const groupsNow = new Set(data.knownGroups);
    knownNow.forEach((code) => trip.species[code] && groupsNow.add(trip.species[code].group));
    const celebrate = !tripComplete(trip, data.known, data.knownGroups, data.local) && tripComplete(trip, knownNow, groupsNow, local);
    go({ kind: 'done', asked: answers.length, wrong: wrongCodes.length, correct: score.correct, total: score.total, saved: null, celebrate });
    const progress = await postTripAnswers(trip.country, answers);
    if (progress) data.setProgress(progress);
    setStep((s) => (s.kind === 'done' ? { ...s, saved: !!progress } : s));
  };

  // The result: a first-try score decides whether to send the player on or to the quiz again.
  const result = step.kind === 'done' ? step : null;
  const score = result && result.total ? result.correct / result.total : 1;
  const passed = score >= PASS_SCORE;
  // The families come right after the first day, before the other units.
  const familiesNext =
    !trip.parent && unit.slug === trip.first_day.slug && !(data.local.families_done || trip.groups.every((g) => data.knownGroups.has(g.slug)));
  const nextOpen = result && !familiesNext ? nextUnit(trip, unit, data.known, data.knownGroups, data.local) : null;
  const following = familiesNext
    ? { title: t('trip_families_title', 'Meet the families'), path: `/trips/${trip.country}/families` }
    : nextOpen && { title: nextOpen.title, path: `/trips/${trip.country}/units/${nextOpen.slug}` };
  const buttonStyle = (primary: boolean) => (primary ? ({ colorPalette: 'primary' } as const) : ({ variant: 'outline', colorPalette: 'primary' } as const));

  return (
    <Page>
      <Page.Header onBack={back} backLabel={trip.name} backFlag={countryCodeToFlag(trip.parent || trip.country)}>
        <Heading color="gray.800" size="xl">
          {unit.title}
        </Heading>
      </Page.Header>
      <Page.Body>
        <Flex direction="column" gap={3} w="full" maxW="640px" mx="auto">
          {step.kind !== 'done' && birds.length + 2 <= 12 ? <StepBar total={birds.length + 2} current={stepIndex} /> : null}
          {step.kind === 'intro' ? (
            <Intro
              unit={unit}
              birds={allBirds}
              knownCount={allBirds.filter((b) => data.known.has(b.code)).length}
              newCount={newCodes.length}
              onCards={() => start(newCodes, { kind: 'card', index: 0 })}
              onAllCards={() => start(unit.species, { kind: 'card', index: 0 })}
              onQuiz={() => start(newCodes, { kind: 'quiz' })}
            />
          ) : null}
          {step.kind === 'card' ? (
            <Card
              key={step.index}
              trip={trip}
              bird={birds[step.index]}
              offSeason={travel.month && !travel.inSeason(birds[step.index].code) ? monthName : ''}
              index={step.index}
              total={birds.length}
              onBack={() => go(step.index === 0 ? { kind: 'intro' } : { kind: 'card', index: step.index - 1 })}
              onNext={() => go(step.index + 1 < birds.length ? { kind: 'card', index: step.index + 1 } : { kind: 'quiz' })}
            />
          ) : null}
          {step.kind === 'quiz' ? <Quiz trip={trip} unit={unit} targets={focus} learned={learnedCodes(trip, data)} difficulty={difficulty} onDone={finish} /> : null}
          {step.kind === 'done' && step.celebrate ? <TripCelebration country={trip.parent || trip.country} name={trip.parent_name || trip.name} onBack={back} /> : null}
          {step.kind === 'done' && !step.celebrate ? (
            <Flex direction="column" gap={3}>
              <Flex align="center" gap={4}>
                <BirdrArtImage filename="birdr-success.png" alt="" width="110px" height="110px" objectFit="contain" bg="transparent" flexShrink={0} />
                <Box>
                  <Text fontSize="2xl" fontWeight="800" color="primary.800">
                    {t('trip_unit_done', 'Unit done')}
                  </Text>
                  <Text color="primary.700">
                    {step.wrong === 0
                      ? t('trip_unit_done_clean', 'Every bird right the first time.')
                      : t('trip_unit_done_mistakes', '{count} birds needed a second look. They are on your shaky list.', { count: step.wrong })}
                  </Text>
                </Box>
              </Flex>
              {step.saved === false ? (
                <Text fontSize="sm" color="primary.700" bg="primary.100" borderRadius="lg" p={3}>
                  {t('trip_not_saved', "Your answers are kept on this device only. Play a game or sign in, and later units will count in your checklist too.")}
                </Text>
              ) : null}
              <Text fontWeight="700" color="primary.800">
                {t('trip_unit_score', '{correct} of {total} right the first time · {percent}%', {
                  correct: step.correct,
                  total: step.total,
                  percent: Math.round(score * 100),
                })}
              </Text>
              {!passed ? (
                <Text color="primary.700" fontSize="sm">
                  {t('trip_unit_retry_hint', 'Get to {target}% before you move on. The lookalikes need another look.', { target: Math.round(PASS_SCORE * 100) })}
                </Text>
              ) : null}
              <Button {...buttonStyle(passed && !following)} onClick={back}>
                {t('trip_back_home', 'Back to the trip')}
              </Button>
              {following ? (
                <Button
                  {...buttonStyle(passed)}
                  whiteSpace="normal"
                  h="auto"
                  minH={10}
                  py={2}
                  onClick={() => {
                    navigate(following.path);
                    window.scrollTo({ top: 0 });
                  }}
                >
                  {t('trip_continue_to', 'Continue to {name}', { name: following.title })}
                </Button>
              ) : null}
              <Button {...buttonStyle(!passed)} onClick={() => go({ kind: 'quiz' })}>
                {t('trip_quiz_again', 'Quiz again')}
              </Button>
            </Flex>
          ) : null}
        </Flex>
      </Page.Body>
    </Page>
  );
}

/** Birds from units already done: the source of review questions and extra wrong answers. */
function learnedCodes(trip: Trip, data: TripData): string[] {
  const done = new Set(data.local.units_done);
  const all = [trip.first_day, ...trip.units, ...trip.endemics.units, ...(trip.plus?.units ?? [])];
  return Array.from(new Set(all.filter((u) => done.has(u.slug)).flatMap((u) => u.species)));
}

function Intro({
  unit,
  birds,
  knownCount,
  newCount,
  onCards,
  onAllCards,
  onQuiz,
}: {
  unit: TripUnit;
  birds: TripSpecies[];
  knownCount: number;
  newCount: number;
  onCards: () => void;
  onAllCards: () => void;
  onQuiz: () => void;
}) {
  const t = useTripText();
  // Some birds known, some new: the cards and the quiz cover only the new ones.
  const partly = knownCount > 0 && newCount < birds.length;
  const testOut = birds.length > 2 && knownCount >= birds.length - 1;
  return (
    <Flex direction="column" gap={3}>
      {unit.intro ? <Text fontSize="md" lineHeight="1.6" color="primary.800">{unit.intro}</Text> : null}
      <Kicker>{t('trip_unit_birds', '{count} birds', { count: birds.length })}</Kicker>
      <Flex gap={2} wrap="wrap">
        {birds.map((b) => (b.images[0] ? <TripThumb key={b.code} media={b.images[0]} alt={b.name} /> : null))}
      </Flex>
      {testOut ? (
        <Box bg="white" borderWidth="1px" borderColor="primary.200" borderRadius="lg" p={3}>
          <Text color="primary.800" mb={2}>
            {t('trip_test_out', 'You already know {known} of these {total}. Go straight to the quiz?', { known: knownCount, total: birds.length })}
          </Text>
          <Button colorPalette="primary" w="full" onClick={onQuiz}>
            {t('trip_quick_check', 'Quick check')}
          </Button>
        </Box>
      ) : null}
      {partly && !testOut ? (
        <Text color="primary.700" fontSize="sm">
          {t('trip_partly_known', 'You know {known} of these {total} already. The cards and the quiz cover the {new} new ones.', {
            known: knownCount,
            total: birds.length,
            new: newCount,
          })}
        </Text>
      ) : null}
      <Button colorPalette="primary" size="lg" onClick={onCards} mt={2}>
        {partly
          ? t('trip_start_new_cards', 'Meet the {count} new birds', { count: newCount })
          : t('trip_start_cards', 'Meet the birds')}
      </Button>
      {partly ? (
        <Button variant="ghost" colorPalette="primary" size="sm" onClick={onAllCards}>
          {t('trip_all_cards', 'Show all {count} birds', { count: birds.length })}
        </Button>
      ) : null}
    </Flex>
  );
}

const SITES_DATASET_URL = 'https://www.gbif.org/dataset/4fa7b334-ce0d-4e88-aaae-2e0c138d049e';

function Card({
  trip,
  bird,
  offSeason,
  index,
  total,
  onBack,
  onNext,
}: {
  trip: Trip;
  bird: TripSpecies;
  /** The travel month's name when the bird is unlikely then, else empty. */
  offSeason: string;
  index: number;
  total: number;
  onBack: () => void;
  onNext: () => void;
}) {
  const t = useTripText();
  const photo = bird.images[0];
  const group = trip.groups.find((g) => g.slug === bird.group);
  return (
    <Flex direction="column" gap={3}>
      <Kicker>{t('trip_bird_of', 'Bird {n} of {total}', { n: index + 1, total })}</Kicker>
      {photo ? (
        <>
          <TripPhoto media={photo} flag />
          <Text fontSize="xs" color="primary.700" mt={-2}>
            {credit(photo, t('trip_photo', 'Photo'))}
          </Text>
        </>
      ) : null}
      <Box>
        <Flex align="center" gap={2} wrap="wrap">
          <Text fontSize="2xl" fontWeight="700" color="primary.800">
            {bird.name}
          </Text>
          {bird.endemic ? <EndemicBadge /> : null}
          {offSeason ? (
            <Text as="span" fontSize="xs" px={2} py={0.5} borderRadius="full" bg="gray.100" color="gray.700">
              {t('trip_month_off', 'Not here in {month}', { month: offSeason })}
            </Text>
          ) : null}
        </Flex>
        <Text fontStyle="italic" color="primary.700">
          {bird.latin}
          {group ? ` · ${group.name}` : ''}
        </Text>
      </Box>
      {bird.look_for.length ? (
        <>
          <Kicker>{t('trip_look_for', 'Look for')}</Kicker>
          <Box as="ul" pl={5} m={0} listStyleType="disc">
            {bird.look_for.map((line, i) => (
              <Box as="li" key={i} mb={1}>
                <BoldText text={line} color="primary.800" />
              </Box>
            ))}
          </Box>
        </>
      ) : null}
      {bird.here ? (
        <Box bg="primary.100" borderRadius="lg" p={3}>
          <Text fontSize="sm" color="primary.800">
            {bird.here}
          </Text>
        </Box>
      ) : null}
      {bird.sites?.length ? <Sites sites={bird.sites} /> : null}
      {bird.images.length > 1 ? (
        <Flex gap={2}>
          {bird.images.slice(1, 3).map((m) => (
            <Box key={m.id} flex={1}>
              <TripPhoto media={m} ratio={5 / 3} flag />
            </Box>
          ))}
        </Flex>
      ) : null}
      <Flex gap={2} mt={2} position="sticky" bottom={6} zIndex={2}>
        <Button variant="solid" bg="white" color="primary.800" borderWidth="1px" borderColor="primary.300" shadow="md" _hover={{ bg: 'primary.50' }} onClick={onBack}>
          {t('trip_back', 'Back')}
        </Button>
        <Button colorPalette="primary" flex={1} shadow="md" onClick={onNext}>
          {index + 1 < total ? t('trip_next_bird', 'Next bird') : t('trip_to_quiz', 'To the quiz')}
        </Button>
      </Flex>
    </Flex>
  );
}

/** The eBird hotspots that report this bird most, with the dataset's attribution. */
function Sites({ sites }: { sites: TripSite[] }) {
  const t = useTripText();
  return (
    <>
      <Kicker>{t('trip_where_to_see', 'Where to see it')}</Kicker>
      <Box as="ul" pl={5} m={0} listStyleType="disc">
        {sites.map((site) => (
          <Box as="li" key={site.id} mb={1} color="primary.800">
            <Link href={`https://ebird.org/hotspot/${site.id}`} target="_blank" rel="noreferrer" color="primary.800" textDecoration="underline">
              {site.name}
            </Link>
            {site.region ? ` · ${site.region}` : ''}
          </Box>
        ))}
      </Box>
      <Text fontSize="xs" color="primary.700" mt={-2}>
        <Link href={SITES_DATASET_URL} target="_blank" rel="noreferrer" color="primary.700">
          {t('trip_sites_source', 'eBird hotspots that report it most. Data: eBird Observation Dataset via GBIF (CC BY 4.0)')}
        </Link>
      </Text>
    </>
  );
}

/** Wrong answers come back at the end of the queue; the unit ends when each bird was right once. */
function Quiz({
  trip,
  unit,
  targets,
  learned,
  difficulty,
  onDone,
}: {
  trip: Trip;
  unit: TripUnit;
  /** The birds to ask about; the rest of the unit only appears as wrong answers. */
  targets: string[];
  learned: string[];
  /** 0 to 1: how far into the trip the player is; later units use closer lookalikes as wrong answers. */
  difficulty: number;
  onDone: (answers: TripAnswer[], right: string[], wrong: string[], score: QuizScore) => void;
}) {
  const t = useTripText();
  const initial = useMemo(() => buildUnitQuiz(trip, targets, learned, Math.random, unit.species, difficulty), [trip, unit, targets, learned, difficulty]);
  const [queue, setQueue] = useState<TripQuestion[]>(initial);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const flagged = useRef<number[]>([]);
  const [viewSpecies, setViewSpecies] = useState<Species | undefined>(undefined);
  const rightOnce = useRef(new Set<string>());
  const wrongOnce = useRef(new Set<string>());
  const asked = useRef(new Map<string, number>());
  const shown = useRef(new Map<string, number[]>());
  const score = useRef<QuizScore>({ correct: 0, total: 0 });
  const answers = useRef<TripAnswer[]>([]);

  if (!queue.length) {
    return (
      <Flex direction="column" gap={3}>
        <Text>{t('trip_no_questions', 'There are no quiz photos for this unit yet.')}</Text>
        <Button colorPalette="primary" onClick={() => onDone([], [], [], { correct: 0, total: 0 })}>
          {t('trip_finish', 'Finish')}
        </Button>
      </Flex>
    );
  }

  const q = queue[index];
  const sp = trip.species[q.code];
  const answered = picked !== null;
  const right = picked === q.code;

  const choose = (option: string) => {
    if (answered) return;
    setPicked(option);
    answers.current.push({
      species_id: sp.species_id,
      answer_id: trip.species[option].species_id,
      media_id: q.image.id,
    });
    asked.current.set(q.code, (asked.current.get(q.code) ?? 0) + 1);
    // The score counts the planned questions on the first try; review birds and second chances don't.
    if (!q.review && !q.retry) {
      score.current.total += 1;
      if (option === q.code) score.current.correct += 1;
    }
    if (option === q.code) {
      rightOnce.current.add(q.code);
    } else {
      wrongOnce.current.add(q.code);
      if (!q.review) {
        // Another photo of the bird at the same difficulty as its first round.
        const seen = [...(shown.current.get(q.code) ?? []), q.image.id];
        shown.current.set(q.code, seen);
        const again = makeQuestion(trip, q.code, unit.species, learned, asked.current.get(q.code) ?? 1, false, Math.random, difficulty, seen);
        if (again) setQueue((list) => [...list, { ...again, retry: true }]);
      }
    }
  };
  const next = () => {
    // Every planned question is asked, then the second chances for what went wrong.
    if (index + 1 < queue.length) {
      setIndex(index + 1);
      setPicked(null);
      return;
    }
    onDone(
      answers.current,
      Array.from(rightOnce.current),
      Array.from(wrongOnce.current).filter((c) => targets.includes(c)),
      score.current
    );
  };

  return (
    <Flex direction="column" gap={3}>
      <Kicker>
        {t('trip_quiz_progress', 'Quiz · question {n} of {total}', { n: index + 1, total: queue.length })}
        {q.review ? ` · ${t('trip_review', 'review')}` : ''}
      </Kicker>
      <ZoomablePlayImage
        key={`${index}-${q.image.id}`}
        previewSrc={playPreviewSrc(q.image.url)}
        fullSrc={playFullSrc(q.image.url)}
        height="clamp(180px, 32vh, 320px)"
        onLoad={() => {}}
        onError={(e) => {
          e.currentTarget.src = '/images/birdr-logo.png';
        }}
      />
      <Flex direction="row" justify="space-between" align="center" wrap="wrap" gap={2}>
        <MediaCredits contributor={q.image.contributor} source={q.image.source} />
        <FlagMediaButton
          media={q.image as unknown as SpeciesImage}
          onFlagSuccess={() => {
            const flaggedIds = [...flagged.current, q.image.id];
            flagged.current = flaggedIds;
            const another = otherPhoto(trip, q.code, flaggedIds);
            if (another) setQueue((list) => list.map((x, i) => (i === index ? { ...x, image: another } : x)));
          }}
        />
      </Flex>
      <Text fontSize="lg" fontWeight="700" color="primary.800">
        {t('trip_which_bird', 'Which bird is this?')}
      </Text>
      <SimpleGrid columns={{ base: 1, md: 2 }} gap={3}>
        {q.options.map((option) => {
          const isAnswer = option === q.code;
          const isPicked = option === picked;
          const spOpt = trip.species[option];
          if (answered) {
            return (
              <Button
                key={option}
                onClick={() => spOpt && setViewSpecies(tripToSpecies(spOpt))}
                gap={4}
                colorPalette={isAnswer ? 'success' : isPicked ? 'error' : 'warning'}
              >
                {spOpt?.name}
              </Button>
            );
          }
          return (
            <Button key={option} colorPalette="primary" onClick={() => choose(option)}>
              {spOpt?.name}
            </Button>
          );
        })}
      </SimpleGrid>
      {answered && !right && picked && trip.species[picked] ? (
        <ComparisonButton
          species1Id={sp.species_id}
          species2Id={trip.species[picked].species_id}
          species1Name={sp.name}
          species2Name={trip.species[picked].name}
          buttonLabel={t('view_comparison', 'Comparison')}
        />
      ) : null}
      <SpeciesModal species={viewSpecies} onClose={() => setViewSpecies(undefined)} isOpen={!!viewSpecies} />
      {answered ? (
        <>
          {!right && sp.look_for[0] ? <BoldText text={sp.look_for.join(' · ')} fontSize="sm" color="primary.700" /> : null}
          <Button colorPalette="primary" onClick={next}>
            {t('trip_next_question', 'Next')}
          </Button>
        </>
      ) : null}
    </Flex>
  );
}

export default TripUnitPage;
