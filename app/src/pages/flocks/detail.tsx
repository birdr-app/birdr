import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  Alert,
  AlertContent,
  AlertIndicator,
  AlertTitle,
  Box,
  Button,
  Container,
  Flex,
  Heading,
  Image,
  Input,
  Spinner,
  Switch,
  Text,
} from '@chakra-ui/react';
import { FaCog } from 'react-icons/fa';
import { FormattedMessage, useIntl } from 'react-intl';
import { useNavigate, useParams } from 'react-router-dom';
import {
  createFlockChallenge,
  getChallengeDetail,
  getFlock,
  getFlockInvitePath,
  getFlockLatestLeaderboardPath,
  getFlockLeaderboardPath,
  getFlockMembersPath,
  getFlockResultPath,
  getFlocksPath,
  leaveFlock,
  setFlockNotifications,
  setFlockPlayContext,
  setStoredMainFlockSlug,
  startFlockChallenge,
  updateFlock,
  updateFlockLogo,
  type ChallengeDetail,
  type Flock,
} from '../../api/flocks';
import { authService } from '../../api/services/auth.service';
import { FlockExtraGames } from '../../components/flocks/extra-games';
import { FlockFaces, FlockLately } from '../../components/flocks/home';
import { timeLeftLabel } from '../../components/flocks/time-left';
import { getSharedGamePath } from '../../api/sharedGames';
import { Page } from '../../shared/components/layout';
import AppContext from '../../core/app-context';
import { getCountryDisplayName } from '../../data/country-names-nl';

export function FlockDetailPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { appLanguage, loadGame, loadPlayer, setGame } = useContext(AppContext);
  const locale = appLanguage || 'en';
  const intl = useIntl();
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [flock, setFlock] = useState<Flock | null>(null);
  // null = untouched, so the field follows the flock's name.
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);
  const [savingSetting, setSavingSetting] = useState<'notifications' | 'renew' | null>(null);

  const toggleNotifications = async (value: boolean) => {
    if (!slug || !flock) return;
    const previous = flock.notifications_enabled;
    setSavingSetting('notifications');
    setFlock({ ...flock, notifications_enabled: value });
    try {
      await setFlockNotifications(slug, value);
    } catch {
      setFlock((f) => (f ? { ...f, notifications_enabled: previous } : f));
    } finally {
      setSavingSetting(null);
    }
  };

  const toggleAutoRenew = async (value: boolean) => {
    if (!slug || !flock) return;
    setSavingSetting('renew');
    setFlock({ ...flock, auto_renew_challenges: value });
    try {
      const saved = await updateFlock(slug, { auto_renew_challenges: value });
      // A PATCH answer carries no faces, activity or games: keep those.
      setFlock((f) => ({ ...f, ...saved }));
    } catch {
      setFlock((f) => (f ? { ...f, auto_renew_challenges: !value } : f));
    } finally {
      setSavingSetting(null);
    }
  };
  const [challengeDetail, setChallengeDetail] = useState<ChallengeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [creatingChallenge, setCreatingChallenge] = useState(false);
  const [startingPlay, setStartingPlay] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const load = useCallback(async () => {
    if (!slug || !authService.getAccessToken()) {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      setLoading(true);
      const flockData = await getFlock(slug);
      setFlock(flockData);
      setStoredMainFlockSlug(flockData.slug);
      if (flockData.active_challenge) {
        setChallengeDetail(await getChallengeDetail(slug, flockData.active_challenge.id));
      } else {
        setChallengeDetail(null);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load');
      setFlock(null);
      setChallengeDetail(null);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveName = async () => {
    const name = nameDraft?.trim();
    if (!slug || !name) return;
    setSavingName(true);
    setError(null);
    try {
      const saved = await updateFlock(slug, { name });
      setFlock((f) => ({ ...f, ...saved }));
      setNameDraft(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update flock');
    } finally {
      setSavingName(false);
    }
  };

  const handleCreateChallenge = async () => {
    if (!slug) return;
    setCreatingChallenge(true);
    setError(null);
    try {
      await createFlockChallenge(slug);
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create challenge');
    } finally {
      setCreatingChallenge(false);
    }
  };

  const beginPlay = async (gameToken: string, playerToken: string, challengeId: number) => {
    localStorage.setItem('game-token', gameToken);
    localStorage.setItem('player-token', playerToken);
    setFlockPlayContext({ flockSlug: slug, challengeId });
    await loadPlayer(playerToken);
    const game = await loadGame(gameToken);
    if (game) {
      setGame(game);
      navigate('/game/play');
    }
  };

  const handleStart = async () => {
    if (!slug || !flock?.active_challenge) return;
    const challengeId = flock.active_challenge.id;
    setStartingPlay(true);
    setError(null);
    try {
      const result = await startFlockChallenge(slug, challengeId);
      await beginPlay(result.game_token, result.player_token, challengeId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to start');
    } finally {
      setStartingPlay(false);
    }
  };

  const handleContinue = async () => {
    if (!slug || !flock?.active_challenge || !challengeDetail?.in_progress_game_token) return;
    const playerToken = challengeDetail.my_player_token;
    if (!playerToken) {
      setError('Missing player token');
      return;
    }
    setStartingPlay(true);
    setError(null);
    try {
      await beginPlay(
        challengeDetail.in_progress_game_token,
        playerToken,
        flock.active_challenge.id
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to continue');
    } finally {
      setStartingPlay(false);
    }
  };

  const handleLogoFile = async (file: File | null) => {
    if (!slug) return;
    setUploadingLogo(true);
    setError(null);
    try {
      const updated = await updateFlockLogo(slug, file);
      setFlock((f) => ({ ...f, ...updated }));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update logo');
    } finally {
      setUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleLeave = async () => {
    if (!slug) return;
    if (!window.confirm('Leave this flock? You can rejoin later with an invite.')) {
      return;
    }
    setLeaving(true);
    setError(null);
    try {
      await leaveFlock(slug);
      navigate(getFlocksPath());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to leave flock');
      setLeaving(false);
    }
  };

  if (!authService.getAccessToken()) {
    return (
      <Page>
        <Page.Header>
          <Heading color="gray.800" size="lg" m={0}>
            <FormattedMessage id="flocks_title" defaultMessage="Flocks" />
          </Heading>
        </Page.Header>
        <Page.Body>
          <Container maxW="container.md" py={4}>
            <Text color="primary.700" mb={4}>
              <FormattedMessage
                id="flocks_login_required"
                defaultMessage="Log in to view your flocks or create a new one."
              />
            </Text>
            <Button colorPalette="primary" onClick={() => navigate('/login')}>
              <FormattedMessage id="login" defaultMessage="Login" />
            </Button>
          </Container>
        </Page.Body>
      </Page>
    );
  }

  if (loading) {
    return (
      <Page>
        <Page.Body>
          <Flex justify="center" py={12}>
            <Spinner size="lg" color="primary.500" />
          </Flex>
        </Page.Body>
      </Page>
    );
  }

  if (!flock) {
    return (
      <Page>
        <Page.Body>
          <Container maxW="container.md" py={4}>
            <Text color="gray.600">
              <FormattedMessage id="flocks_not_found" defaultMessage="Flock not found." />
            </Text>
          </Container>
        </Page.Body>
      </Page>
    );
  }

  const challenge = flock.active_challenge;
  const board = challengeDetail?.leaderboard;
  const me = board?.me ?? null;
  const attempt = challengeDetail?.my_ranked_attempt;
  const players = board?.total_participants ?? 0;
  const openLeaderboard = () =>
    navigate(challenge ? getFlockLeaderboardPath(slug, challenge.id) : getFlockLatestLeaderboardPath(slug));

  return (
    <Page>
      <Page.Header>
        <Flex align="center" gap={3} w="100%">
          {flock.logo_url ? (
            <Image src={flock.logo_url} alt="" boxSize="64px" borderRadius="xl" objectFit="cover" />
          ) : null}
          <Box flex="1" minW={0}>
            <Heading color="gray.800" size="lg" m={0}>
              {flock.name}
            </Heading>
            <Text fontSize="sm" color="gray.600">
              {getCountryDisplayName(flock.default_country, locale)} ·{' '}
              <FormattedMessage id="flocks_member_count" defaultMessage="{count} members" values={{ count: flock.member_count }} />
            </Text>
          </Box>
          {flock.is_member ? (
            <Button
              variant="ghost"
              color="primary.700"
              onClick={() => setSettingsOpen((v) => !v)}
              aria-expanded={settingsOpen}
              aria-label={intl.formatMessage({ id: 'flock_home_settings', defaultMessage: 'Flock settings' })}
              data-testid="flock-settings-button"
            >
              <FaCog />
            </Button>
          ) : null}
        </Flex>
      </Page.Header>
      <Page.Body>
        <Container maxW="container.md" py={4}>
          {error && (
            <Alert.Root status="error" mb={4}>
              <AlertIndicator />
              <AlertContent>
                <AlertTitle>{error}</AlertTitle>
              </AlertContent>
            </Alert.Root>
          )}

          {flock.is_member && settingsOpen ? (
            <Box data-testid="flock-settings" bg="white" borderWidth="2px" borderColor="primary.200" borderRadius="xl" px={4} py={2} mb={4}>
              {flock.is_owner ? (
                <Box py={2} borderBottomWidth="1px" borderColor="primary.100">
                  <Text fontWeight="700" color="primary.800" mb={1}>
                    <FormattedMessage id="flocks_name" defaultMessage="Flock name" />
                  </Text>
                  <Flex
                    as="form"
                    gap={2}
                    onSubmit={(e: React.FormEvent) => {
                      e.preventDefault();
                      void saveName();
                    }}
                  >
                    <Input
                      value={nameDraft ?? flock.name}
                      onChange={(e) => setNameDraft(e.target.value)}
                      maxLength={120}
                      aria-label={intl.formatMessage({ id: 'flocks_name', defaultMessage: 'Flock name' })}
                      data-testid="flock-name-input"
                    />
                    <Button
                      type="submit"
                      colorPalette="primary"
                      loading={savingName}
                      disabled={!nameDraft?.trim() || nameDraft.trim() === flock.name}
                    >
                      <FormattedMessage id="save" defaultMessage="Save" />
                    </Button>
                  </Flex>
                </Box>
              ) : null}
              <Flex justify="space-between" align="center" gap={4} py={2}>
                <Box>
                  <Text fontWeight="700" color="primary.800">
                    <FormattedMessage id="flock_notifications" defaultMessage="Notifications" />
                  </Text>
                  <Text fontSize="sm" color="primary.600">
                    <FormattedMessage
                      id="flock_notifications_hint"
                      defaultMessage="New challenge, last day to play, the results, and new extra games."
                    />{' '}
                    <FormattedMessage
                      id="flock_notifications_web_note"
                      defaultMessage="Notifications arrive in the Motmot mobile app."
                    />
                  </Text>
                </Box>
                <Switch.Root
                  checked={!!flock.notifications_enabled}
                  onCheckedChange={(e: { checked: boolean }) => void toggleNotifications(e.checked === true)}
                  disabled={savingSetting === 'notifications'}
                  colorPalette="primary"
                >
                  <Switch.HiddenInput />
                  <Switch.Control />
                </Switch.Root>
              </Flex>
              {flock.is_admin ? (
                <Flex justify="space-between" align="center" gap={4} py={2} borderTopWidth="1px" borderColor="primary.100">
                  <Box>
                    <Text fontWeight="700" color="primary.800">
                      <FormattedMessage id="flock_auto_renew" defaultMessage="Auto-renew challenges" />
                    </Text>
                    <Text fontSize="sm" color="primary.600">
                      <FormattedMessage
                        id="flock_auto_renew_hint"
                        defaultMessage="When a challenge ends, a new one starts with the same title, country and length."
                      />
                    </Text>
                  </Box>
                  <Switch.Root
                    checked={!!flock.auto_renew_challenges}
                    onCheckedChange={(e: { checked: boolean }) => void toggleAutoRenew(e.checked === true)}
                    disabled={savingSetting === 'renew'}
                    colorPalette="primary"
                  >
                    <Switch.HiddenInput />
                    <Switch.Control />
                  </Switch.Root>
                </Flex>
              ) : null}
            </Box>
          ) : null}

          {flock.is_admin && settingsOpen ? (
            <Flex gap={3} alignItems="center" flexWrap="wrap" mb={4}>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  if (file) void handleLogoFile(file);
                }}
              />
              <Button
                variant="ghost"
                size="sm"
                color="gray.600"
                fontWeight="500"
                px={0}
                h="auto"
                minH="unset"
                loading={uploadingLogo}
                onClick={() => logoInputRef.current?.click()}
              >
                {flock.logo_url ? (
                  <FormattedMessage id="flocks_change_logo" defaultMessage="Change logo" />
                ) : (
                  <FormattedMessage id="flocks_add_logo" defaultMessage="Add logo" />
                )}
              </Button>
              {flock.logo_url ? (
                <Button
                  variant="ghost"
                  size="sm"
                  color="gray.500"
                  fontWeight="500"
                  px={0}
                  h="auto"
                  minH="unset"
                  loading={uploadingLogo}
                  onClick={() => void handleLogoFile(null)}
                >
                  <FormattedMessage id="flocks_remove_logo" defaultMessage="Remove logo" />
                </Button>
              ) : null}
            </Flex>
          ) : null}

          {flock.is_member && !flock.is_owner && settingsOpen ? (
            <Button
              variant="ghost"
              colorPalette="red"
              mt={6}
              loading={leaving}
              onClick={() => void handleLeave()}
            >
              <FormattedMessage id="flocks_leave" defaultMessage="Leave flock" />
            </Button>
          ) : null}

          {flock.is_member ? (
            <FlockFaces
              faces={flock.faces ?? []}
              memberCount={flock.member_count}
              onOpen={() => navigate(getFlockMembersPath(slug))}
              onInvite={() => navigate(getFlockInvitePath(slug))}
            />
          ) : null}

          <Heading size="md" mb={2}>
            <FormattedMessage id="flock_league" defaultMessage="Flock league" />
          </Heading>
          {challenge ? (
            <>
              <Flex direction="column" align="center" bg="primary.700" color="white" borderRadius="2xl" borderWidth="2px" borderColor="primary.400" p={5} data-testid="flock-now">
                <Text fontWeight="700" color="primary.100" mb={2}>
                  <FormattedMessage id="flock_league_quiz" defaultMessage="This week's quiz · {count} birds" values={{ count: challenge.length }} />
                </Text>
                {me || attempt ? (
                  <Text
                    as={attempt ? 'button' : 'p'}
                    fontSize="4xl"
                    fontWeight="800"
                    color="#fcd34d"
                    cursor={attempt ? 'pointer' : undefined}
                    onClick={attempt ? () => navigate(getFlockResultPath(attempt.result_token)) : undefined}
                  >
                    {me ? `#${me.rank}  ` : ''}
                    {me ? `${me.correct_count}/${me.length}` : `${attempt!.correct_count}/${challenge.length}`}
                  </Text>
                ) : null}
                {challenge.status === 'active' && flock.is_member && challengeDetail?.can_play_ranked ? (
                  <Button w="full" size="lg" bg="#fbbf24" color="primary.900" loading={startingPlay} onClick={() => void handleStart()}>
                    <FormattedMessage id="flocks_play" defaultMessage="Play challenge" />
                  </Button>
                ) : null}
                {challenge.status === 'active' && flock.is_member && challengeDetail?.in_progress_game_token ? (
                  <Button w="full" size="lg" bg="#fbbf24" color="primary.900" loading={startingPlay} onClick={() => void handleContinue()}>
                    <FormattedMessage id="flocks_continue_game" defaultMessage="Continue game" />
                  </Button>
                ) : null}
                <Text fontSize="sm" fontWeight="600" color="primary.100" mt={2}>
                  {[
                    players === 1
                      ? intl.formatMessage({ id: 'flock_players_one', defaultMessage: '1 player' })
                      : intl.formatMessage({ id: 'flock_players', defaultMessage: '{count} players' }, { count: players }),
                    timeLeftLabel(challenge.ends_at, intl),
                  ].filter(Boolean).join(' · ')}
                </Text>
                <Button variant="plain" color="primary.100" textDecoration="underline" mt={1} onClick={openLeaderboard}>
                  <FormattedMessage id="flock_league_full" defaultMessage="View leaderboard" />
                </Button>
              </Flex>
            </>
          ) : (
            <Box>
              <Text fontSize="sm" color="gray.600" mb={3}>
                <FormattedMessage id="flocks_no_active_challenge" defaultMessage="No active challenge" />
              </Text>
              {flock.is_admin ? (
                <Button colorPalette="primary" loading={creatingChallenge} onClick={() => void handleCreateChallenge()}>
                  <FormattedMessage id="flock_league_start" defaultMessage="Start the Flock league" />
                </Button>
              ) : null}
            </Box>
          )}
          {!challenge ? (
            <Button variant="outline" colorPalette="primary" w="full" mt={2} onClick={openLeaderboard}>
              <FormattedMessage id="flock_league_full" defaultMessage="View leaderboard" />
            </Button>
          ) : null}
          <Box mb={6} />
          {flock.is_member ? (
            <>
              <FlockExtraGames
                games={flock.extra_games ?? []}
                finishedTotal={flock.extra_games_finished_total}
                showFinished={showHistory}
                onCreate={() => navigate(`/start?flock=${encodeURIComponent(slug)}`)}
                onToggleHistory={() => setShowHistory((v) => !v)}
              />
              <FlockLately activity={flock.activity ?? []} onOpenGame={(token) => navigate(getSharedGamePath(token))} />
            </>
          ) : null}
        </Container>
      </Page.Body>
    </Page>
  );
}

export default FlockDetailPage;
