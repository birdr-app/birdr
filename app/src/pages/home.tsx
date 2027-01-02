import { Box, Button, Flex, Heading, Image, Link, Text } from '@chakra-ui/react';
import { AppIcon } from '../components/app-icon';
import { useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  countryCodeToFlag,
  findInProgressBirdrJourney,
  getStoredBirdrJourneyCountryCode,
  type BirdrJourneyListItem,
} from '../api/birdrJourney';
import { CourseCard } from '../components/course-card';
import { TRIP_LOCALES } from '../api/trip';
import { BirdrArtImage } from '../components/birdr-art-image';
import { Feedback } from '../components/feedback';
import { LeagueHomeCard } from '../components/league-home-card';
import { getLeagueOverview } from '../api/league';
import { listFlocks, pickMainFlock, type Flock } from '../api/flocks';
import { useMyHighscore } from '../components/use-my-highscore';
import { HomeCountryShortcut } from '../components/home-country-shortcut';
import { shortRegionName } from '../data/country-groups';
import { FlockHomeCard } from '../components/flock-home-card';
import { useSurvivalHint } from '../components/use-survival-hint';
import { DashTile, HomeSwitch, MonthBirdsCard, TrickyTile } from '../components/home-dashboard';
import { ChallengeCard } from '../components/challenge-card';
import { TripSection } from '../components/trip-section';
import { loadCurrentTrip, saveCurrentTrip, type CurrentTrip } from '../core/current-trip';
import { useTripText } from './trip/use-trip';
import { TrickyBirdsCard } from '../components/tricky-birds-card';
import { readSurvivalSession } from '../api/survival';
import { modeVisibility } from '../core/game-modes';
import { isNewVisitor, sawOnboarding } from '../core/placement';
import { useGameModes } from '../core/use-game-modes';
import { UpdateListItemCard } from '../components/updates/update-list-item';
import { Loading } from '../components/loading';
import AppContext from '../core/app-context';
import { useAuthProfile } from '../core/auth-profile-context';
import { loadUpdates, type UpdateListItem } from '../core/updates';
import { getCountryDisplayName } from '../data/country-names-nl';
import { UseCountries } from '../user/use-countries';
import { Page } from '../shared/components/layout';

const APP_STORE_URL = 'https://apps.apple.com/us/app/motmot-bird-id-quiz/id6745144189';
const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=pro.birdr.app';
const APP_STORE_BADGE = '/images/app-store.png';
const PLAY_STORE_BADGE = '/images/google-play.png';

const HomePage = () => {
  const { player, loading, appLanguage, country } = useContext(AppContext);
  const { isAuthenticated, profile, ready: profileReady } = useAuthProfile();
  const locale = appLanguage || 'en';
  const navigate = useNavigate();
  const [updates, setUpdates] = useState<UpdateListItem[]>([]);
  const [activeJourney, setActiveJourney] = useState<BirdrJourneyListItem | null>(null);
  const modes = useGameModes();
  const [inLeague, setInLeague] = useState(false);
  const [inFlock, setInFlock] = useState(false);
  const [currentTrip, setCurrentTrip] = useState<CurrentTrip | null>(loadCurrentTrip);
  const t = useTripText();
  const [mainFlock, setMainFlock] = useState<Flock | null>(null);
  const survival = useSurvivalHint(profile?.country_code?.toUpperCase());
  const highscore = useMyHighscore(profile?.country_code?.toUpperCase());
  const intl = useIntl();
  // The country the learn section is about: your profile's, or else the one you play in.
  const learnCountry =
    (isAuthenticated ? profile?.country_code?.toUpperCase() : undefined) || country?.code?.toUpperCase() || undefined;
  const { countries } = UseCountries();
  const countryName = (code: string | undefined) =>
    code ? shortRegionName(getCountryDisplayName(countries.find((c) => c.code === code) ?? country, locale)) : '';

  useEffect(() => {
    if (!profileReady || !isAuthenticated) {
      setInFlock(false);
      setMainFlock(null);
      return undefined;
    }
    let cancelled = false;
    listFlocks()
      .then((flocks) => {
        if (cancelled) return;
        setInFlock(flocks.length > 0);
        setMainFlock(pickMainFlock(flocks));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [profileReady, isAuthenticated]);

  useEffect(() => {
    if (!profileReady || !isAuthenticated) {
      setInLeague(false);
      return undefined;
    }
    let cancelled = false;
    getLeagueOverview()
      .then((overview) => {
        if (!cancelled) setInLeague((overview.memberships ?? []).length > 0);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [profileReady, isAuthenticated]);


  const loadActiveJourney = useCallback(async () => {
    try {
      const storedCountry = getStoredBirdrJourneyCountryCode();
      const journey = await findInProgressBirdrJourney([
        storedCountry,
        isAuthenticated ? profile?.country_code ?? null : null,
      ]);
      setActiveJourney(journey);
    } catch {
      setActiveJourney(null);
    }
  }, [profile?.country_code, isAuthenticated]);

  useEffect(() => {
    loadUpdates(player?.token, locale).then(setUpdates).catch(() => {});
  }, [player?.token, locale]);

  useEffect(() => {
    if (!profileReady) return;
    if (!isAuthenticated) {
      setActiveJourney(null);
    }
    loadActiveJourney();
  }, [loadActiveJourney, profile?.country_code, isAuthenticated, profileReady]);

  // Trip prep texts exist in English and Dutch.
  const showTrips = TRIP_LOCALES.includes(locale);

  const vis = modeVisibility({
    gamesPlayed: modes.gamesPlayed,
    showAll: modes.showAll,
    inLeague,
    inFlock,
    playedSurvival: !!readSurvivalSession(),
    unlockSeen: modes.unlockSeen,
  });

  // A first visit starts at the welcome screen instead of this page.
  if (isNewVisitor()) return <Navigate to="/welcome" replace />;

  // Until the first finished game, someone who came through the welcome screen gets one thing to do.
  const newcomer = sawOnboarding() && modes.gamesPlayed === 0 && !modes.showAll && !inLeague && !activeJourney;

  const startButton = (
    <Button
      onClick={() => navigate('/start')}
      colorPalette="primary"
      height="auto"
      py={4}
      px={4}
      bg="primary.500"
      borderWidth="2px"
      borderColor="primary.400"
      borderRadius="full"
    >
      <Flex align="center" gap={4} width="full" textAlign="left">
        <BirdrArtImage
          filename="birdr-start-game.png"
          alt=""
          width="88px"
          height="88px"
          objectFit="contain"
          bg="transparent"
          overflow="visible"
          flexShrink={0}
        />
        <Flex direction="column" flex={1} minW={0}>
          <Text fontSize="xl" fontWeight="700" color="primary.50" lineClamp={2}>
            <FormattedMessage id="start game" defaultMessage="Start a new game" />
          </Text>
          <Text fontSize="sm" fontWeight="600" color="primary.100">
            <FormattedMessage
              id="start_game_home_hint"
              defaultMessage="Just one quick game"
            />
          </Text>
        </Flex>
      </Flex>
    </Button>
  );

  // A trip you opened gets its own tab next to home.
  const trip = !newcomer && showTrips ? currentTrip : null;
  const changeTrip = (value: CurrentTrip | null) => {
    setCurrentTrip(value);
    saveCurrentTrip(value);
  };
  const dashboard = !newcomer && vis.dashboard;
  const homeCountry = isAuthenticated ? profile?.country_code?.toUpperCase() : undefined;
  const language = (profile?.language || player?.language || locale).toLowerCase();

  // A challenge you are busy with stays on home, whichever country the Learn section shows.
  const challengeCard = activeJourney ? (
    <ChallengeCard
      key={activeJourney.country.code}
      countryCode={activeJourney.country.code}
      countryName={countryName(activeJourney.country.code)}
      locale={locale}
    />
  ) : null;
  // The Learn country's own card already shows a challenge of that country.
  const otherChallengeCard = activeJourney?.country.code === learnCountry ? null : challengeCard;

  return (
    <Page>
      <Page.Header>
        <></>
      </Page.Header>
      <Page.Body>
        {loading ? (
          <Loading />
        ) : (
          <Flex direction="column" gap={4}>
            {vis.showUnlockBanner ? (
              <Box bg="#fffbeb" borderWidth="2px" borderColor="#fcd34d" borderRadius="xl" px={4} py={3}>
                <Flex justify="space-between" align="start" gap={3}>
                  <Box>
                    <Text fontWeight="800" color="primary.800">
                      <FormattedMessage id="modes_unlocked_title" defaultMessage="🎉 New game modes unlocked!" />
                    </Text>
                    <Text fontSize="sm" color="primary.700">
                      <FormattedMessage
                        id="modes_unlocked_body"
                        defaultMessage="Survival and the National league are now on your home screen. Have fun!"
                      />
                    </Text>
                  </Box>
                  <Button size="xs" variant="ghost" colorPalette="primary" onClick={modes.dismissUnlock}>
                    <FormattedMessage id="close" defaultMessage="Close" />
                  </Button>
                </Flex>
              </Box>
            ) : null}

            {trip ? (
              <HomeSwitch
                tab={trip.tab}
                homeLabel={`${profile?.country_code ? `${countryCodeToFlag(profile.country_code)} ` : ''}${t('home_tab_home', 'At home')}`}
                tripLabel={`${countryCodeToFlag(trip.country) || '🧳'} ${t('home_tab_trip', 'Trip')}`}
                onChange={(tab) => changeTrip({ ...trip, tab })}
              />
            ) : null}
            {trip && trip.tab === 'trip' ? (
              <TripSection
                country={trip.country}
                locale={locale}
                onSwitch={(code) => changeTrip({ country: code, tab: 'trip' })}
                onRemove={() => changeTrip(null)}
              />
            ) : (
              <>
            <SectionHeader
              id="home_learn"
              title="Learn"
              name={countryName(learnCountry)}
              aside={learnCountry ? <HomeCountryShortcut countryCode={learnCountry} /> : null}
            />
            <Flex direction="column" gap={3} w="full">
              <CourseCard
                countryCode={learnCountry}
                locale={locale}
                beside={challengeCard}
                fallback={
                  <>
                  {learnCountry ? (
                    <ChallengeCard countryCode={learnCountry} countryName={countryName(learnCountry)} locale={locale} />
                  ) : (
                    <Button
                      onClick={() => navigate('/journey/intro')}
                      colorPalette="secondary"
                      height="auto"
                      py={3}
                      px={4}
                      w="full"
                      bg="secondary.700"
                      borderRadius="xl"
                      whiteSpace="normal"
                    >
                      <Text fontSize="lg" fontWeight="700" color="primary.50">
                        <FormattedMessage id="country_challenge" defaultMessage="Country challenge" />
                      </Text>
                    </Button>
                  )}
                  {otherChallengeCard}
                  </>
                }
              />
              {showTrips && !newcomer && !trip ? (
                <Button
                  onClick={() => navigate('/trips')}
                  variant="outline"
                  height="auto"
                  py={3}
                  px={4}
                  w="full"
                  bg="white"
                  borderWidth="2px"
                  borderColor="secondary.300"
                  borderRadius="xl"
                  whiteSpace="normal"
                  data-testid="home-trips"
                >
                  <Flex align="center" gap={3} width="full" textAlign="left">
                    <AppIcon name="trip" />
                    <Flex direction="column" flex={1} minW={0}>
                      <Text fontSize="lg" fontWeight="700" color="primary.800" lineClamp={2}>
                        <FormattedMessage id="trip_title" defaultMessage="Trip prep" />
                      </Text>
                      <Text fontSize="sm" fontWeight="600" color="primary.700">
                        <FormattedMessage id="trip_home_hint" defaultMessage="Learn the birds before you travel" />
                      </Text>
                    </Flex>
                  </Flex>
                </Button>
              ) : null}
            </Flex>

            <SectionHeader id="home_practise" title="Practise" />
            {dashboard ? (
              <Flex direction="column" gap={3}>
                <DashTile
                  wide
                  icon="play"
                  title={t('home_quick_game', 'Quick game')}
                  tone="brown"
                  art={<BirdrArtImage filename="birdr-start-game.png" alt="" width="72px" height="72px" objectFit="contain" bg="transparent" overflow="visible" />}
                  hint={t('start_game_home_hint', 'Just one quick game')}
                  onClick={() => navigate('/start')}
                  testId="home-quick-game"
                />
                {isAuthenticated && modes.showMenuExtras ? <TrickyTile countryCode={homeCountry} language={language} /> : null}
              </Flex>
            ) : (
              <>
                {!newcomer && isAuthenticated && modes.showMenuExtras ? (
                  <TrickyBirdsCard countryCode={homeCountry} language={language} />
                ) : null}
                {startButton}
              </>
            )}
            {dashboard && homeCountry ? <MonthBirdsCard countryCode={homeCountry} locale={locale} /> : null}

            {newcomer ? (
              <Button variant="outline" colorPalette="primary" onClick={() => navigate('/welcome')}>
                <FormattedMessage id="onb_check_level" defaultMessage="Check my level" />
              </Button>
            ) : (
              <>
            {vis.survival === 'full' || vis.league === 'full' || vis.flocks === 'full' ? (
            <SectionHeader id="home_compete" title="Compete" />
            ) : null}
            <Flex direction="column" gap={3} w="full">
            {dashboard ? (
              <>
                {vis.league === 'full' ? <LeagueHomeCard /> : null}
                {mainFlock && vis.flocks === 'full' ? <FlockHomeCard flock={mainFlock} /> : null}
                <Flex gap={3} align="stretch">
                  {vis.survival === 'full' ? (
                    <DashTile icon="survival" title={t('survival', 'Survival')} hint={survival.leader} art={survival.best ? <Text fontSize="40px" lineHeight="48px" fontWeight="800" color="primary.800" aria-label={survival.bestLabel}>{survival.best}</Text> : undefined} onClick={() => navigate('/survival')} testId="home-survival" />
                  ) : null}
                  {vis.flocks === 'full' && !mainFlock ? (
                    <DashTile
                      icon="flock"
                      title={t('flocks_title', 'Flocks')}
                      onClick={() => navigate(isAuthenticated ? '/flocks/list' : '/flocks/intro')}
                      testId="home-flocks"
                    />
                  ) : null}
                  <DashTile
                    icon="trophy"
                    title={t('home_highscores', 'Highscores')}
                    art={highscore ? <Text fontSize="40px" lineHeight="48px" fontWeight="800" color="primary.800">#{highscore.rank}</Text> : undefined}
                    hint={
                      highscore && homeCountry
                        ? `${countryCodeToFlag(homeCountry)} ${intl.formatMessage({ id: highscore.play_level, defaultMessage: highscore.play_level })} · ${highscore.length}`
                        : undefined
                    }
                    onClick={() => {
                      const params = new URLSearchParams(homeCountry ? { country: homeCountry } : {});
                      if (highscore) {
                        params.set('playLevel', highscore.play_level);
                        params.set('length', String(highscore.length));
                        params.set('media', highscore.media);
                      }
                      navigate(`/scores/?${params}`);
                    }}
                    testId="home-highscores"
                  />
                </Flex>
              </>
            ) : (
              <>
            {vis.survival === 'full' ? (
              <Button
                onClick={() => navigate('/survival')}
                colorPalette="primary"
                height="auto"
                py={3}
                px={4}
                w="full"
                bg="primary.700"
                borderWidth="2px"
                borderColor="primary.400"
                borderRadius="xl"
                whiteSpace="normal"
              >
                <Flex align="center" gap={3} width="full" textAlign="left">
                  {survival.best ? (
                    <Text fontSize="40px" lineHeight="48px" minW="56px" textAlign="center" fontWeight="800" color="primary.50" aria-label={survival.bestLabel}>
                      {survival.best}
                    </Text>
                  ) : (
                    <AppIcon name="survival" color="primary.50" />
                  )}
                  <Flex direction="column" flex={1} minW={0}>
                    <Text fontSize="lg" fontWeight="700" color="primary.50">
                      <FormattedMessage id="survival" defaultMessage="Survival" />
                    </Text>
                    <Text fontSize="sm" fontWeight="600" color="primary.200" whiteSpace="pre-line">
                      {survival.leader ?? <FormattedMessage id="survival_home_hint" defaultMessage="One mistake and you're out" />}
                    </Text>
                  </Flex>
                </Flex>
              </Button>
            ) : null}
            {vis.league === 'full' ? <LeagueHomeCard /> : null}
              </>
            )}
            </Flex>

            {!dashboard && vis.flocks === 'full' && mainFlock ? <FlockHomeCard flock={mainFlock} /> : null}
            {!dashboard && vis.flocks === 'full' && !mainFlock ? (
              <Button
                onClick={() => navigate(isAuthenticated ? '/flocks/list' : '/flocks/intro')}
                variant="outline"
                height="auto"
                py={3}
                px={4}
                w="full"
                bg="white"
                borderWidth="2px"
                borderColor="secondary.300"
                borderRadius="xl"
                whiteSpace="normal"
                data-testid="home-flocks"
              >
                <Flex align="center" gap={3} width="full" textAlign="left">
                  <AppIcon name="flock" />
                  <Flex direction="column" flex={1} minW={0}>
                    <Text fontSize="lg" fontWeight="700" color="primary.800">
                      <FormattedMessage id="flocks_title" defaultMessage="Flocks" />
                    </Text>
                    <Text fontSize="sm" fontWeight="600" color="primary.700">
                      <FormattedMessage id="flocks_home_my_cta" defaultMessage="Play club challenges with your friends" />
                    </Text>
                  </Flex>
                </Flex>
              </Button>
            ) : null}

              </>
            )}

            {vis.hasLocked ? (
              <Box borderWidth="2px" borderStyle="dashed" borderColor="secondary.200" borderRadius="xl" px={4} py={3} textAlign="center">
                <Text fontSize="sm" color="primary.800">
                  {vis.survival === 'locked' && vis.league === 'locked' && vis.flocks === 'locked' ? (
                    <FormattedMessage id="home_locked_all" defaultMessage="League, Survival and Flocks arrive after a few more games." />
                  ) : (
                    <FormattedMessage id="home_locked_more" defaultMessage="More ways to compete arrive after a few more games." />
                  )}
                </Text>
                <Button size="sm" variant="ghost" colorPalette="primary" textDecoration="underline" onClick={() => modes.setShowAll(true)}>
                  <FormattedMessage id="home_show_all_modes" defaultMessage="Show all game modes" />
                </Button>
              </Box>
            ) : null}
              </>
            )}

            {!newcomer ? (
              <>
            <Flex
              gap={3}
              flexDirection="row"
              justifyContent="space-evenly"
              alignItems="center"
              mt={2}
            >
              <Link
                href={APP_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                display="inline-block"
                aria-label="Download on the App Store"
              >
                <Image
                  src={APP_STORE_BADGE}
                  alt="Download on the App Store"
                  height="48px"
                  style={{ display: 'block' }}
                />
              </Link>
              <Link
                href={PLAY_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                display="inline-block"
                aria-label="Get it on Google Play"
                flexShrink={0}
              >
                <Image
                  src={PLAY_STORE_BADGE}
                  alt="Get it on Google Play"
                  height="48px"
                  style={{ display: 'block' }}
                />
              </Link>
            </Flex>

            <Feedback />
            {updates && updates.length > 0 && <UpdateListItemCard update={updates[0]} />}
            <Button variant="ghost" colorPalette="primary" onClick={() => navigate('/updates')}>
              <FormattedMessage id="more updates" defaultMessage="More updates" />
            </Button>
              </>
            ) : null}
          </Flex>
        )}
      </Page.Body>
    </Page>
  );
};

/** Heading of one of the three ways to use the site: learn, practise, compete. */
function SectionHeader({ id, title, name, aside }: { id: string; title: string; name?: string; aside?: ReactNode }) {
  return (
    <Flex mt={2} align="center" justify="space-between" gap={3}>
    <Box>
      <Heading as="h2" size="lg" color="primary.800">
        {name || <FormattedMessage id={id} defaultMessage={title} />}
      </Heading>
    </Box>
    {aside}
    </Flex>
  );
}

export default HomePage;
