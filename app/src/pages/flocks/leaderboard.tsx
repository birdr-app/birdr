import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  AlertContent,
  AlertIndicator,
  AlertTitle,
  Button,
  Container,
  Flex,
  Heading,
  Spinner,
  Text,
} from '@chakra-ui/react';
import { FormattedMessage } from 'react-intl';
import { useNavigate, useParams } from 'react-router-dom';
import {
  buildFlockChallengeShareUrl,
  formatFlockLeaderboardShareMessage,
  getFlock,
  getFlockDetailPath,
  getFlockLeaderboard,
  getFlockResultPath,
  getFlockStandings,
  type FlockStandingRow,
  type Flock,
  type LeaderboardPayload,
} from '../../api/flocks';
import { authService } from '../../api/services/auth.service';
import { BirdrArtImage } from '../../components/birdr-art-image';
import { FlockRankRow } from '../../components/flocks/home';
import { Page } from '../../shared/components/layout';

export function FlockLeaderboardPage() {
  const { slug = '', challengeId: challengeIdParam } = useParams<{
    slug: string;
    challengeId: string;
  }>();
  const challengeId = Number(challengeIdParam);
  const navigate = useNavigate();
  const [standings, setStandings] = useState<FlockStandingRow[]>([]);
  const [standingsFailed, setStandingsFailed] = useState(false);
  // Without a running week there is only the total.
  const [tab, setTab] = useState<'week' | 'total'>(challengeIdParam ? 'week' : 'total');
  const [flock, setFlock] = useState<Flock | null>(null);
  const [board, setBoard] = useState<LeaderboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!slug || !authService.getAccessToken()) {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      setLoading(true);
      const [flockData, leaderboard, total] = await Promise.all([
        getFlock(slug),
        challengeId ? getFlockLeaderboard(slug, challengeId) : Promise.resolve(null),
        // The week's table must not depend on the totals.
        getFlockStandings(slug).catch(() => null),
      ]);
      setFlock(flockData);
      setBoard(leaderboard);
      setStandings(total?.rows ?? []);
      setStandingsFailed(!total);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load');
      setBoard(null);
    } finally {
      setLoading(false);
    }
  }, [slug, challengeId]);

  useEffect(() => {
    void load();
  }, [load]);

  const challenge =
    flock?.active_challenge?.id === challengeId ? flock.active_challenge : null;
  const meUserId = board?.me?.user_id ?? null;

  const handleShareLeaderboard = async () => {
    if (!flock || !challenge?.public_token) return;
    const shareUrl =
      challenge.share_url || buildFlockChallengeShareUrl(challenge.public_token);
    const shareMessage = formatFlockLeaderboardShareMessage(
      flock.name,
      challenge.title,
      shareUrl
    );
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: flock.name, text: shareMessage, url: shareUrl });
        return;
      }
    } catch {
      // fall through
    }
    try {
      await navigator.clipboard.writeText(shareMessage);
    } catch {
      // ignore
    }
  };

  return (
    <Page>
      <Page.Header>
        <Heading color="gray.800" size="lg" m={0}>
          <FormattedMessage id="flock_league" defaultMessage="Flock league" />
        </Heading>
      </Page.Header>
      <Page.Body>
        <Container maxW="container.md" py={4}>
          {flock ? (
            <Text fontSize="sm" color="gray.600" mb={1}>
              {flock.name}
            </Text>
          ) : null}
          {error ? (
            <Alert.Root status="error" mb={4}>
              <AlertIndicator />
              <AlertContent>
                <AlertTitle>{error}</AlertTitle>
              </AlertContent>
            </Alert.Root>
          ) : null}

          <Flex bg="primary.50" borderRadius="lg" p={1} my={3} role="tablist">
            {(['week', 'total'] as const).map((value) => (
              <Button
                key={value}
                flex="1"
                size="sm"
                role="tab"
                aria-selected={tab === value}
                variant={tab === value ? 'solid' : 'ghost'}
                colorPalette="primary"
                onClick={() => setTab(value)}
              >
                {value === 'week' ? (
                  <FormattedMessage id="flock_league_this_week" defaultMessage="This week" />
                ) : (
                  <FormattedMessage id="flock_league_total" defaultMessage="Total" />
                )}
              </Button>
            ))}
          </Flex>

          {loading ? (
            <Flex justify="center" py={8}>
              <Spinner size="sm" color="primary.500" />
            </Flex>
          ) : (
            <>
              <BirdrArtImage filename="birdr-leaderboard.png" alt="" maxW="220px" mx="auto" mb={4} objectFit="contain" />
              {tab === 'week' ? (
                <>
                  {!board?.top.length ? (
                    <Text fontSize="sm" color="gray.600">
                      <FormattedMessage id="flocks_leaderboard_empty" defaultMessage="No scores yet." />
                    </Text>
                  ) : (
                    [...board.top, ...(board.me && board.me.rank > 10 ? [board.me] : [])].map((entry) => (
                      <FlockRankRow
                        key={entry.user_id}
                        rank={entry.rank}
                        name={entry.display_name}
                        value={entry.score_label}
                        mine={entry.user_id === meUserId}
                        onClick={entry.result_token ? () => navigate(getFlockResultPath(entry.result_token)) : undefined}
                      />
                    ))
                  )}
                  {board?.me && challenge?.public_token ? (
                    <Flex justify="center" mt={2}>
                      <Button variant="outline" colorPalette="primary" onClick={() => void handleShareLeaderboard()}>
                        <FormattedMessage id="flocks_share_leaderboard" defaultMessage="Share leaderboard" />
                      </Button>
                    </Flex>
                  ) : null}
                </>
              ) : (
                <>
                  <Text fontSize="sm" color="gray.600" mb={2}>
                    <FormattedMessage id="flock_league_total_hint" defaultMessage="Medals from finished weeks" />
                  </Text>
                  {standingsFailed ? (
                    <Text fontSize="sm" color="red.600">
                      <FormattedMessage id="flock_league_total_failed" defaultMessage="Could not load the totals." />
                    </Text>
                  ) : !standings.length ? (
                    <Text fontSize="sm" color="gray.600">
                      <FormattedMessage id="flocks_leaderboard_empty" defaultMessage="No scores yet." />
                    </Text>
                  ) : null}
                  {standings.map((row) => (
                    <FlockRankRow
                      key={row.user_id}
                      rank={row.rank}
                      name={row.display_name}
                      value={`🥇${row.gold}  🥈${row.silver}  🥉${row.bronze}`}
                      mine={row.is_me}
                    />
                  ))}
                  {flock?.history_path ? (
                    <Button variant="ghost" colorPalette="primary" mt={2} onClick={() => window.location.assign(flock.history_path!)}>
                      <FormattedMessage id="flock_home_progress" defaultMessage="Progress" />
                    </Button>
                  ) : null}
                </>
              )}
            </>
          )}

          <Flex mt={6}>
            <Button variant="outline" onClick={() => navigate(getFlockDetailPath(slug))}>
              <FormattedMessage id="back_to_flock" defaultMessage="Back to flock" />
            </Button>
          </Flex>
        </Container>
      </Page.Body>
    </Page>
  );
}

export default FlockLeaderboardPage;
