import { Box, Button, Flex, Heading, Text } from '@chakra-ui/react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Trip, TripLocalState } from '../../api/trip';
import { testBirds, TESTS_OPEN_AT, weakGroups, type TestMode } from '../../core/trip-test';
import { Bar } from './parts';
import { useTripText } from './use-trip';

/** Share of the trip's own birds you know, and how many more open the tests. */
export function testsProgress(trip: Trip, known: Set<string>) {
  const birds = testBirds(trip);
  const have = birds.filter((c) => known.has(c)).length;
  const missing = Math.max(0, Math.ceil(birds.length * TESTS_OPEN_AT) - have);
  return { have, total: birds.length, missing, open: birds.length > 0 && missing === 0 };
}

/** "Check yourself": the harder games with trip birds only, and the weak spots. */
export function TripChecks({ country, trip, local, known }: { country: string; trip: Trip; local: TripLocalState; known: Set<string> }) {
  const navigate = useNavigate();
  const t = useTripText();
  const [anyway, setAnyway] = useState(false);
  const progress = testsProgress(trip, known);
  const start = (mode: TestMode) => navigate(`/trips/${country}/test/${mode}`);
  const weak = weakGroups(trip, known, local.shaky);
  if (!progress.total) return null;

  if (!progress.open && !anyway) {
    return (
      <Flex direction="column" gap={2} borderWidth="2px" borderStyle="dashed" borderColor="primary.200" borderRadius="xl" p={3} data-testid="trip-checks-locked">
        <Heading as="h2" size="md" color="primary.800">
          🔒 {t('trip_checks_title', 'Check yourself')}
        </Heading>
        <Text fontSize="sm" color="primary.700">
          {t('trip_checks_locked', 'Learn {count} more birds to open', { count: progress.missing })}
        </Text>
        <Bar value={progress.have} total={progress.have + progress.missing} />
        <Button size="sm" variant="ghost" colorPalette="primary" onClick={() => setAnyway(true)}>
          {t('trip_checks_anyway', 'Try anyway')}
        </Button>
      </Flex>
    );
  }

  const rows: { mode: TestMode; icon: string; title: string; hint: string }[] = [
    { mode: 'type', icon: '⌨️', title: t('trip_test_type', 'Type the name'), hint: t('trip_test_type_hint', 'No multiple choice') },
    {
      mode: 'survival',
      icon: '❤️',
      title: t('trip_test_survival', 'Trip survival'),
      hint: local.survival_best
        ? t('trip_test_best', 'Best: {count}', { count: local.survival_best })
        : t('trip_test_survival_hint', "One miss and it's over"),
    },
  ];
  return (
    <Flex direction="column" gap={3}>
      <Box>
        <Heading as="h2" size="lg" color="primary.800">
          {t('trip_checks_title', 'Check yourself')}
        </Heading>
        <Text fontSize="sm" color="primary.700">
          {t('trip_checks_hint', 'Harder games with your trip birds only')}
        </Text>
      </Box>
      {rows.map((row) => (
        <Button
          key={row.mode}
          variant="outline"
          height="auto"
          w="full"
          p={3}
          bg="white"
          borderColor="primary.200"
          borderRadius="xl"
          whiteSpace="normal"
          onClick={() => start(row.mode)}
          data-testid={`trip-test-${row.mode}`}
        >
          <Flex align="center" gap={3} w="full" textAlign="left">
            <Text fontSize="2xl" aria-hidden>
              {row.icon}
            </Text>
            <Box flex={1} minW={0}>
              <Text fontWeight="700" color="primary.800">
                {row.title}
              </Text>
              <Text fontSize="sm" fontWeight="500" color="primary.700">
                {row.hint}
              </Text>
            </Box>
          </Flex>
        </Button>
      ))}
      {weak.length ? (
        <Flex direction="column" gap={2} bg="white" borderWidth="1px" borderColor="primary.200" borderRadius="xl" p={4}>
          <Text fontWeight="700" color="primary.800">
            {t('trip_test_weak', 'Weak spots')}
          </Text>
          {weak.map((g) => (
            <Box key={g.slug}>
              <Flex justify="space-between" gap={2}>
                <Text fontSize="sm" color="primary.800">
                  {g.name}
                </Text>
                <Text fontSize="sm" color="primary.700">
                  {g.known}/{g.total}
                </Text>
              </Flex>
              <Bar value={g.known} total={g.total} />
            </Box>
          ))}
          <Button colorPalette="primary" onClick={() => start('weak')} data-testid="trip-test-weak">
            {t('trip_test_weak_start', 'Practise weak spots')}
          </Button>
        </Flex>
      ) : null}
    </Flex>
  );
}
