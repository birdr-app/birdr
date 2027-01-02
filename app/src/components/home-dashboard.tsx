import { Box, Button, Flex, Heading, Text } from '@chakra-ui/react';
import { AppIcon } from './app-icon';
import type { AppIconName } from '../core/icon-paths';
import { useContext, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { countryCodeToFlag } from '../api/birdrJourney';
import {
  fetchBirdsThisMonth,
  fetchTroubleSpots,
  practiceApiErrorMessage,
  startMonthPractice,
  type BirdsThisMonth,
  type TroubleSpotsResponse,
} from '../api/practice';
import AppContext from '../core/app-context';
import { withTravelMonth } from '../api/trip';
import { getCountryDisplayName } from '../data/country-names-nl';
import { useTripMonth } from '../pages/trip/month';
import { TripChecks, testsProgress } from '../pages/trip/checks';
import { Bar, ProgressRing } from '../pages/trip/parts';
import { orderedUnits, tripNextStep, useRegionKnown, useTrip, useTripText } from '../pages/trip/use-trip';
import { useCachedState } from '../core/home-cache';

/** "At home" or the trip you are preparing. */
export function HomeSwitch({
  tab,
  homeLabel,
  tripLabel,
  onChange,
}: {
  tab: 'home' | 'trip';
  homeLabel: string;
  tripLabel: string;
  onChange: (tab: 'home' | 'trip') => void;
}) {
  return (
    <Flex role="tablist" gap={1} p={1} borderWidth="1px" borderColor="secondary.200" borderRadius="full">
      {(['home', 'trip'] as const).map((key) => (
        <Button
          key={key}
          role="tab"
          aria-selected={tab === key}
          data-testid={`home-tab-${key}`}
          flex={1}
          minW={0}
          borderRadius="full"
          bg={tab === key ? 'secondary.700' : 'transparent'}
          color={tab === key ? 'white' : 'primary.800'}
          _hover={{ bg: tab === key ? 'secondary.700' : 'secondary.50' }}
          onClick={() => onChange(key)}
        >
          {key === 'home' ? homeLabel : tripLabel}
        </Button>
      ))}
    </Flex>
  );
}

/** A small square of the dashboard. */
export function DashTile({
  icon,
  title,
  hint,
  tone,
  art,
  wide,
  onClick,
  testId,
}: {
  icon: AppIconName;
  title: string;
  hint?: string;
  /** 'brown' is the main action, in the colours of the Start a new game button. */
  tone?: 'olive' | 'brown';
  /** A picture instead of the icon. */
  art?: ReactNode;
  /** The full width, with the picture on the left. */
  wide?: boolean;
  onClick: () => void;
  testId: string;
}) {
  return (
    <Button
      onClick={onClick}
      variant="outline"
      flex={wide ? undefined : 1}
      w={wide ? 'full' : undefined}
      minW={0}
      height="auto"
      p={3}
      bg={tone === 'brown' ? 'primary.500' : tone === 'olive' ? '#F1F5DC' : 'white'}
      colorPalette="primary"
      borderWidth="2px"
      borderColor={tone === 'brown' ? 'primary.400' : tone === 'olive' ? '#B9CC5E' : 'secondary.200'}
      borderRadius="xl"
      _hover={tone === 'brown' ? { bg: 'primary.600' } : undefined}
      whiteSpace="normal"
      data-testid={testId}
    >
      <Flex direction={wide ? 'row' : 'column'} align="center" gap={wide ? 4 : 1} w="full" textAlign={wide ? 'left' : 'center'}>
        <Flex justify="center" minW={wide ? '72px' : undefined}>{art ?? <AppIcon name={icon} size={48} />}</Flex>
        <Box flex={wide ? 1 : undefined} minW={0}>
        <Text fontWeight="700" fontSize={tone === 'brown' ? 'lg' : undefined} color={tone === 'brown' ? 'primary.50' : 'primary.800'}>
          {title}
        </Text>
        {hint ? (
          <Text fontSize="sm" fontWeight={tone === 'brown' ? '600' : '500'} color={tone === 'brown' ? 'primary.100' : 'primary.800'} whiteSpace="pre-line">
            {hint}
          </Text>
        ) : null}
        </Box>
      </Flex>
    </Button>
  );
}

/** Tricky birds as a tile: how much there is to fix. Renders nothing when there is nothing. */
export function TrickyTile({ countryCode, language }: { countryCode?: string; language: string }) {
  const navigate = useNavigate();
  const t = useTripText();
  const [data, setData] = useCachedState<TroubleSpotsResponse | null>(`tricky:${countryCode}:${language}`, null);

  useEffect(() => {
    let cancelled = false;
    fetchTroubleSpots(countryCode, language)
      .then((response) => {
        if (!cancelled) setData(response);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [countryCode, language]);

  const pairs = data?.pairs.filter((p) => !p.fixed).length ?? 0;
  const birds = data?.species.filter((s) => !s.fixed && s.wrongly_answered > 0).length ?? 0;
  if (!pairs && !birds) return null;
  return (
    <DashTile
      wide
      icon="tricky"
      title={t('trouble_spots', 'My tricky birds')}
      hint={
        pairs
          ? t('home_pairs_to_fix', '{count} pairs to fix', { count: pairs })
          : t('home_birds_to_fix', '{count} birds to fix', { count: birds })
      }
      tone="olive"
      onClick={() => navigate('/trouble-spots')}
      testId="home-tricky-tile"
    />
  );
}

/** The trip tab: how ready you are, what to do next and the way there. */
export function TripDashboard({ country, onRemove }: { country: string; onRemove: () => void }) {
  const navigate = useNavigate();
  const t = useTripText();
  const { trip: base, error, reload, local, known, knownGroups } = useTrip(country);
  const travel = useTripMonth(country);
  const regionKnown = useRegionKnown(base?.regions ?? []);
  const trip = base ? withTravelMonth(base, travel.firstDay) : null;
  const open = () => navigate(`/trips/${country}`);

  if (!trip) {
    return error ? (
      <Button variant="outline" colorPalette="primary" onClick={reload}>
        {t('trip_retry', 'Try again')}
      </Button>
    ) : null;
  }

  const codes = Object.keys(trip.species);
  const added = (trip.regions ?? []).filter((r) => local.regions.includes(r.country));
  const total = codes.length + added.reduce((n, r) => n + r.species_count, 0);
  const knownTotal =
    codes.filter((c) => known.has(c)).length +
    added.reduce((n, r) => n + Math.min(regionKnown[r.country] ?? 0, r.species_count), 0);
  const step = tripNextStep(trip, local, known, knownGroups);
  const units = orderedUnits(trip, knownGroups);
  const unitsDone = units.filter((u) => local.units_done.includes(u.slug) || u.species.every((c) => known.has(c))).length;
  const path = [
    { title: trip.first_day.title, hint: '', done: local.units_done.includes(trip.first_day.slug), now: step?.kind === 'first_day' },
    {
      title: t('trip_families_title', 'Meet the families'),
      hint: '',
      done: local.families_done || trip.groups.every((g) => knownGroups.has(g.slug)),
      now: step?.kind === 'families',
    },
    ...((trip.lookalikes ?? []).length
      ? [{ title: t('trip_lookalikes_title', 'Lookalikes from home'), hint: '', done: !!local.lookalikes_done, now: step?.kind === 'lookalikes' }]
      : []),
    {
      title: t('trip_units_section', 'Units'),
      hint: t('home_trip_units', '{done} of {total} done', { done: unitsDone, total: units.length }),
      done: unitsDone === units.length,
      now: step?.kind === 'unit',
    },
    ...(added.length
      ? [{ title: t('trip_regions_section', 'Regions'), hint: added.map((r) => r.name).join(', '), done: knownTotal >= total, now: false }]
      : []),
    {
      title: t('trip_checks_title', 'Check yourself'),
      hint: testsProgress(trip, known).open ? t('home_trip_tests_open', 'Open now') : t('home_trip_tests_at', 'Opens at 50%'),
      done: false,
      now: !step && testsProgress(trip, known).open,
    },
  ];
  // Knowing half of the birds already, from any game, counts as on your way.
  const notStarted =
    !local.cards_seen.length && !local.units_done.length && !local.families_done && knownTotal * 2 < total;
  const nextTitle =
    step?.kind === 'families'
      ? t('trip_families_title', 'Meet the families')
      : step?.kind === 'lookalikes'
        ? t('trip_lookalikes_title', 'Lookalikes from home')
        : step?.kind === 'first_day' || step?.kind === 'unit'
          ? step.unit.title
          : t('trip_all_done', "You've done every unit. Have a great trip.");
  const goNext = () => {
    if (step?.kind === 'families') navigate(`/trips/${country}/families`);
    else if (step?.kind === 'lookalikes') navigate(`/trips/${country}/lookalikes`);
    else if (step?.kind === 'first_day' || step?.kind === 'unit') navigate(`/trips/${country}/units/${step.unit.slug}`);
    else open();
  };

  return (
    <Flex direction="column" gap={3}>
      <Button onClick={open} height="auto" w="full" p={4} bg="secondary.700" borderRadius="xl" whiteSpace="normal">
        <Flex align="center" gap={4} w="full" textAlign="left">
          <ProgressRing value={total ? knownTotal / total : 0} size={84} />
          <Box flex={1} minW={0}>
            <Text color="white" fontSize="xl" fontWeight="800">
              {t('trip_known_count', '{known} of {total} species', { known: knownTotal, total })}
            </Text>
          </Box>
        </Flex>
      </Button>

      <Box borderWidth="1px" borderColor="secondary.200" borderRadius="xl" p={4}>
        <Text fontSize="xs" fontWeight="700" textTransform="uppercase" color="primary.700">
          {notStarted
            ? t('trip_title', 'Trip prep')
            : step?.kind === 'first_day'
              ? t('trip_start_here', 'Start here')
              : t('trip_next', 'Next')}
        </Text>
        <Text fontSize="xl" fontWeight="700" color="primary.800" mb={2}>
          {nextTitle}
        </Text>
        <Button colorPalette="primary" bg="primary.500" w="full" onClick={goNext} data-testid="home-trip-next">
          {notStarted
            ? t('home_start_trip', 'Start {country} trip prep', { country: trip.name })
            : t('trip_continue', 'Continue')}
        </Button>
      </Box>

      <Heading as="h2" size="lg" color="primary.800" mt={2}>
        {t('home_trip_path', 'Your path')}
      </Heading>
      <Box borderWidth="1px" borderColor="secondary.200" borderRadius="xl" px={4} py={1}>
        {path.map((row, i) => (
          <Flex key={row.title} align="center" gap={3} py={2} borderTopWidth={i ? '1px' : 0} borderColor="secondary.100">
            <Flex
              boxSize="30px"
              flexShrink={0}
              align="center"
              justify="center"
              borderRadius="full"
              borderWidth="3px"
              borderColor={row.done ? 'secondary.500' : row.now ? 'primary.500' : 'secondary.200'}
              bg={row.done ? 'secondary.500' : 'transparent'}
              color={row.done ? 'white' : 'primary.800'}
              fontSize="sm"
              fontWeight="800"
            >
              {row.done ? '✓' : i + 1}
            </Flex>
            <Box minW={0}>
              <Text fontWeight="700" color="primary.800">
                {row.title}
              </Text>
              {row.hint ? (
                <Text fontSize="sm" color="primary.700">
                  {row.hint}
                </Text>
              ) : null}
            </Box>
          </Flex>
        ))}
      </Box>

      <TripChecks country={country} trip={trip} local={local} known={known} />

      <Button variant="ghost" colorPalette="primary" onClick={open}>
        {t('home_trip_open', 'Open the trip')}
      </Button>
      <Button size="sm" variant="ghost" colorPalette="primary" textDecoration="underline" onClick={onRemove}>
        {t('home_trip_remove', 'Remove from home')}
      </Button>
    </Flex>
  );
}

/** A practice asks this many birds at most (PRACTICE_LENGTH on the server). */
const MONTH_ROUND = 20;

/** How many of this month's birds at home you know, and a drill on the rest. Nothing without data. */
export function MonthBirdsCard({ countryCode, locale }: { countryCode: string; locale: string }) {
  const navigate = useNavigate();
  const t = useTripText();
  const { loadGame, loadPlayer, setGame } = useContext(AppContext);
  const [data, setData] = useCachedState<BirdsThisMonth | null>(`month:${countryCode}`, null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchBirdsThisMonth(countryCode)
      .then((response) => {
        if (!cancelled) setData(response);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [countryCode]);

  if (!data?.total || data.country !== countryCode) return null;
  const month = new Date(2000, data.month - 1, 1).toLocaleString(locale, { month: 'long' });
  const left = data.total - data.known;

  const practise = async () => {
    setStarting(true);
    setError(null);
    try {
      const result = await startMonthPractice(countryCode);
      localStorage.setItem('player-token', result.player_token);
      localStorage.setItem('game-token', result.game.token);
      await loadPlayer(result.player_token);
      const game = await loadGame(result.game.token);
      if (game) {
        setGame(game);
        navigate('/game/play');
      }
    } catch (e: unknown) {
      setError(practiceApiErrorMessage(e));
    } finally {
      setStarting(false);
    }
  };

  return (
    <Flex direction="column" gap={2} bg="white" borderWidth="1px" borderColor="secondary.200" borderRadius="xl" p={4} data-testid="home-month-birds">
      <Box>
        <Text fontSize="lg" fontWeight="800" color="primary.800">
          {t('home_month_title', 'Birds this month')}
        </Text>
        <Text fontSize="sm" color="primary.700">
          {countryCodeToFlag(countryCode)}{' '}
          {t('home_month_where', 'Most reported in {country} in {month}', {
            country: getCountryDisplayName({ code: countryCode, name: data.country_name }, locale),
            month,
          })}
        </Text>
      </Box>
      <Text color="primary.800">{t('home_month_known', 'You know {known} of {total}', { known: data.known, total: data.total })}</Text>
      <Bar value={data.known} total={data.total} />
      <Button variant="outline" colorPalette="primary" loading={starting} onClick={() => void practise()} data-testid="home-month-start">
        {!left
          ? t('home_month_again', 'Practise them again')
          : left > MONTH_ROUND
            ? t('home_month_practise_some', 'Practise {count} of them', { count: MONTH_ROUND })
            : t('home_month_practise', 'Practise the other {count}', { count: left })}
      </Button>
      {error ? (
        <Text fontSize="sm" color="error.600">
          {error}
        </Text>
      ) : null}
    </Flex>
  );
}
