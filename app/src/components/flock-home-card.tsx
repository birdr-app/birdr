import { Box, Button, Flex, Image, Text } from '@chakra-ui/react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getChallengeDetail, type Flock, type ChallengeDetail } from '../api/flocks';
import { useTripText } from '../pages/trip/use-trip';
import { AppIcon } from './app-icon';
import { useCachedState } from '../core/home-cache';

/** Your Flock, with how its league stands this week. */
export function FlockHomeCard({ flock }: { flock: Flock }) {
  const navigate = useNavigate();
  const t = useTripText();
  const [detail, setDetail] = useCachedState<ChallengeDetail | null>(`flock:${flock.slug}`, null);
  const challenge = flock.active_challenge?.status === 'active' ? flock.active_challenge : null;
  const challengeId = challenge?.id;

  useEffect(() => {
    if (!challengeId) return undefined;
    let cancelled = false;
    getChallengeDetail(flock.slug, challengeId)
      .then((response) => {
        if (!cancelled) setDetail(response);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [flock.slug, challengeId]);

  const board = challenge && detail?.challenge.id === challenge.id ? detail.leaderboard : null;
  const me = board?.me;
  // "#1 · 5 players · 3 days"
  let line = t('flock_no_active_challenge', 'No active challenge');
  if (challenge) {
    const players = board?.total_participants;
    const seconds = Math.floor((Date.parse(challenge.ends_at ?? '') - Date.now()) / 1000);
    let time = '';
    if (seconds > 0) {
      const [unit, size] =
        seconds >= 86400 ? (['days', 86400] as const) : seconds >= 3600 ? (['hours', 3600] as const) : (['minutes', 60] as const);
      const count = Math.max(1, Math.round(seconds / size));
      const one = { days: '1 day', hours: '1 hour', minutes: '1 min' }[unit];
      const many = { days: '{count} days', hours: '{count} hours', minutes: '{count} min' }[unit];
      time = t(count === 1 ? `home_flock_${unit}_one` : `home_flock_${unit}`, count === 1 ? one : many, { count });
    }
    line = [
      board ? (me ? `#${me.rank}` : t('home_flock_waiting', 'Your turn')) : '',
      players === undefined
        ? ''
        : t(players === 1 ? 'home_flock_players_one' : 'home_flock_players', players === 1 ? '1 player' : '{count} players', { count: players }),
      time,
    ].filter(Boolean).join(' · ');
  }

  return (
    <Button
      onClick={() => navigate(`/flocks/${flock.slug}`)}
      height="auto"
      w="full"
      p={4}
      bg="primary.700"
      borderRadius="xl"
      whiteSpace="normal"
      data-testid="home-flocks"
    >
      <Flex align="center" gap={4} w="full" textAlign="left">
        {flock.logo_url ? (
          <Image src={flock.logo_url} alt="" boxSize="56px" borderRadius="lg" objectFit="cover" bg="white" flexShrink={0} />
        ) : (
          <AppIcon name="flock" size={56} color="primary.50" />
        )}
        <Box flex={1} minW={0}>
          <Text color="white" fontSize="xl" fontWeight="800" truncate>
            {flock.name}
          </Text>
          <Text color="white">{line}</Text>
        </Box>
      </Flex>
    </Button>
  );
}
