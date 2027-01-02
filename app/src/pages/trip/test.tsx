import { Box, Button, Flex, Heading, Input, SimpleGrid, Text } from '@chakra-ui/react';
import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { postTripAnswers, updateTripState, type Trip, type TripAnswer } from '../../api/trip';
import { buildTest, recordTest, suggestBirds, type TestMode } from '../../core/trip-test';
import type { TripQuestion } from '../../core/trip-quiz';
import { Page } from '../../shared/components/layout';
import { Kicker } from '../course/parts';
import { TripBackLink, TripLoading, TripPhoto, credit } from './parts';
import { useTrip, useTripText, type TripData } from './use-trip';

/** The server takes this many answers in one request. */
const ANSWERS_PER_POST = 60;

/** /trips/:country/test/:mode: type the name, trip survival or the weak spots. */
export function TripTestPage() {
  const { country: countryParam = '', mode: modeParam = '' } = useParams();
  const country = countryParam.toUpperCase();
  const mode: TestMode = modeParam === 'survival' || modeParam === 'weak' ? modeParam : 'type';
  const data = useTrip(country);
  const [run, setRun] = useState(0);
  // The birds asked depend on what you know, so wait for your progress.
  if (!data.trip || !data.progress) return <TripLoading error={data.error} onRetry={data.reload} />;
  return <TestRun key={`${country}-${mode}-${run}`} trip={data.trip} mode={mode} data={data} onAgain={() => setRun(run + 1)} />;
}

function TestRun({ trip, mode, data, onAgain }: { trip: Trip; mode: TestMode; data: TripData; onAgain: () => void }) {
  const t = useTripText();
  const navigate = useNavigate();
  const [queue] = useState<TripQuestion[]>(() => buildTest(trip, mode, data.known, data.local.shaky));
  const [index, setIndex] = useState(0);
  /** The answered bird's code, '' for "I don't know", null while the question is open. */
  const [picked, setPicked] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [done, setDone] = useState<{ saved: boolean | null } | null>(null);
  const right = useRef<string[]>([]);
  const wrong = useRef<string[]>([]);
  const answers = useRef<TripAnswer[]>([]);

  const title = {
    type: t('trip_test_type', 'Type the name'),
    survival: t('trip_test_survival', 'Trip survival'),
    weak: t('trip_test_weak', 'Weak spots'),
  }[mode];
  const q = queue[index];
  const sp = q ? trip.species[q.code] : undefined;
  const answered = picked !== null;
  const correct = answered && picked === q?.code;
  const back = () => navigate(`/trips/${trip.country}`);

  const choose = (code: string) => {
    if (answered || !sp) return;
    setPicked(code);
    (code === q.code ? right : wrong).current.push(q.code);
    if (code) answers.current.push({ species_id: sp.species_id, answer_id: trip.species[code].species_id, media_id: q.image.id });
  };

  const finish = async () => {
    setDone({ saved: null });
    data.setLocal(updateTripState(trip.country, (s) => recordTest(s, mode, right.current, wrong.current)));
    let saved = true;
    for (let i = 0; i < answers.current.length; i += ANSWERS_PER_POST) {
      const progress = await postTripAnswers(trip.country, answers.current.slice(i, i + ANSWERS_PER_POST));
      if (progress) data.setProgress(progress);
      else saved = false;
    }
    setDone({ saved });
  };

  const next = () => {
    if ((mode === 'survival' && !correct) || index + 1 >= queue.length) {
      void finish();
      return;
    }
    setIndex(index + 1);
    setPicked(null);
    setQuery('');
  };

  const run = t('trip_test_run', '{count} in a row', { count: right.current.length });

  return (
    <Page>
      <Page.Header>
        <Heading color="gray.800" size="2xl">
          {title}
        </Heading>
      </Page.Header>
      <Page.Body>
        <Flex direction="column" gap={3} w="full" maxW="640px" mx="auto">
          <TripBackLink to={trip.country} name={trip.name} />
          {!q || !sp ? (
            <Text>{t('trip_test_nothing', 'Nothing to practise here.')}</Text>
          ) : done ? (
            <>
              <Text fontSize="2xl" fontWeight="800" color="primary.800">
                {mode === 'survival' ? run : t('trip_test_score', '{correct} of {total} right', { correct: right.current.length, total: queue.length })}
              </Text>
              {mode === 'survival' ? (
                <Text color="primary.700">{t('trip_test_best', 'Best: {count}', { count: data.local.survival_best ?? 0 })}</Text>
              ) : null}
              {done.saved === false ? <Text color="primary.700">{t('trip_not_saved', "Your answers weren't saved. They still count on this device.")}</Text> : null}
              {wrong.current.length ? (
                <Text color="primary.800">
                  {t('trip_test_missed', 'Missed: {birds}', { birds: wrong.current.map((c) => trip.species[c]?.name).join(', ') })}
                </Text>
              ) : null}
              <Button colorPalette="primary" onClick={onAgain}>
                {t('trip_quiz_again', 'Quiz again')}
              </Button>
              <Button variant="outline" colorPalette="primary" onClick={back}>
                {t('trip_back', 'Back')}
              </Button>
            </>
          ) : (
            <>
              <Kicker>{mode === 'survival' ? run : t('trip_quiz_progress', 'Quiz · question {n} of {total}', { n: index + 1, total: queue.length })}</Kicker>
              <TripPhoto key={q.image.id} media={q.image} />
              <Text fontSize="xs" color="primary.600">
                {credit(q.image, t('trip_photo', 'Photo'))}
              </Text>
              <Text fontSize="lg" fontWeight="700" color="primary.800">
                {t('trip_which_bird', 'Which bird is this?')}
              </Text>
              {mode === 'type' && !answered ? (
                <>
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('trip_test_type_placeholder', 'Start typing a bird name')}
                    autoComplete="off"
                    autoFocus
                    size="lg"
                    bg="white"
                    data-testid="trip-test-input"
                  />
                  {suggestBirds(trip, query).map((code) => (
                    <Button key={code} variant="outline" colorPalette="primary" justifyContent="flex-start" onClick={() => choose(code)}>
                      {trip.species[code].name}
                    </Button>
                  ))}
                  <Button variant="ghost" colorPalette="primary" onClick={() => choose('')}>
                    {t('trip_test_skip', "I don't know")}
                  </Button>
                </>
              ) : null}
              {mode !== 'type' ? (
                <SimpleGrid columns={{ base: 1, md: 2 }} gap={3}>
                  {q.options.map((option) => (
                    <Button
                      key={option}
                      colorPalette={!answered ? 'primary' : option === q.code ? 'success' : option === picked ? 'error' : 'warning'}
                      onClick={() => choose(option)}
                    >
                      {trip.species[option]?.name}
                    </Button>
                  ))}
                </SimpleGrid>
              ) : null}
              {answered ? (
                <Box>
                  <Text fontWeight="700" color={correct ? 'success.600' : 'error.600'} aria-live="polite">
                    {correct ? t('trip_test_right', 'Right: {name}', { name: sp.name }) : t('trip_test_wrong', 'It was {name}', { name: sp.name })}
                  </Text>
                  {!correct && sp.look_for.length ? (
                    <Text fontSize="sm" color="primary.700">
                      {sp.look_for.join(' · ').replace(/\*\*/g, '')}
                    </Text>
                  ) : null}
                  <Button colorPalette="primary" w="full" mt={2} onClick={next}>
                    {t('trip_next_question', 'Next')}
                  </Button>
                </Box>
              ) : null}
            </>
          )}
        </Flex>
      </Page.Body>
    </Page>
  );
}
