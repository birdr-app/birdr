import React, { useCallback, useState, useEffect, useMemo, useRef } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Linking, ActivityIndicator, Image } from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { useProfile } from '../context/ProfileContext';
import { useTranslation } from '../i18n/TranslationContext';
import { getCountryDisplayName } from '../i18n/countryNames';
import { loadUpdates, UpdateListItem } from '../api/updates';
import { UpdateListItemCard } from '../components/UpdateListItemCard';
import {
  findInProgressBirdrJourney,
  getStoredBirdrJourneyCountryCode,
  type BirdrJourneyListItem,
} from '../api/birdrJourney';
import { loadCountries, type Country } from '../api/countries';
import { AppIcon } from '../components/AppIcon';
import { GameArtImage } from '../components/GameArtImage';
import { colors } from '../theme';
import { getMoodImage } from '../constants/birdrMoodImages';
import { getStartGameImage } from '../constants/birdrFlockImages';
import { useVisualStyle } from '../context/VisualStyleContext';
import { useGame } from '../context/GameContext';
import { useGameModes } from '../context/GameModesContext';
import { modeVisibility } from '../game/gameModes';
import { TRIP_LOCALES } from '../api/trip';
import { DashTile, HomeSwitch, TrickyTile } from '../components/HomeDashboard';
import { ChallengeCard } from '../components/ChallengeCard';
import { TripSection } from '../components/TripSection';
import { CourseCard } from '../components/CourseCard';
import type { PlayLevel } from '../game/playLevel';
import { useMyHighscore } from '../components/useMyHighscore';
import { HomeCountryShortcut } from '../components/HomeCountryShortcut';
import { shortRegionName } from '../lib/countryGroups';
import { MonthBirdsCard } from '../components/MonthBirdsCard';
import { loadCurrentTrip, saveCurrentTrip, tripFlag, type CurrentTrip } from '../lib/currentTrip';
import { TrickyBirdsCard } from '../components/TrickyBirdsCard';
import { listFlocks, pickMainFlock, type Flock } from '../api/flocks';
import { FlockHomeCard } from '../components/FlockHomeCard';
import { useSurvivalHint } from '../components/useSurvivalHint';
import { FeedbackForm } from '../components/FeedbackForm';
import { isNewVisitor, sawOnboarding } from '../lib/onboarding';
import { useSoftUpdateAvailable } from '../hooks/useSoftUpdateAvailable';
import { fetchLeague, fetchLeagueOverview, pickMainLeague, type LeagueCountry, type LeagueDetail } from '../api/league';
import { leagueFlag } from '../lib/league';
import {
  formatChallengeCountdown,
  getChallengeTimeRemaining,
} from '../utils/challengeCountdown';
import { useCachedState } from '../lib/homeCache';

type RootStackParamList = {
  Home: undefined;
  Start: undefined;
  Scores: { countryCode?: string; playLevel?: PlayLevel; length?: string; media?: string } | undefined;
  BirdrJourneyIntro: undefined;
  BirdrJourneyProgress: { countryCode: string };
  Course: undefined;
  Courses: undefined;
  Updates: undefined;
  UpdateDetail: { updateId: number };
  Help: undefined;
  Login: undefined;
  SurvivalStart: undefined;
  TripList: undefined;
  FlockList: undefined;
  FlockIntro: undefined;
  SurvivalScores: { countryCode?: string } | undefined;
  League: { countryCode?: string } | undefined;
};

/** Heading of one of the three ways to use the app: learn, practise, compete. */
function SectionHeader({ title, aside }: { title: string; aside?: React.ReactNode }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionHeaderText}>
        <Text style={styles.sectionTitle} accessibilityRole="header">{title}</Text>
      </View>
      {aside}
    </View>
  );
}

export function HomeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList, 'Home'>>();
  const { t, locale } = useTranslation();
  const { visualStyle } = useVisualStyle();
  const { isAuthenticated } = useAuth();
  const { profile, ready: profileReady } = useProfile();
  const softUpdate = useSoftUpdateAvailable();
  const [updates, setUpdates] = useCachedState<UpdateListItem[]>(`updates:${locale}`, []);
  const [activeJourney, setActiveJourney] = useCachedState<BirdrJourneyListItem | null>('journey', null);
  const [leagueDetail, setLeagueDetail] = useCachedState<LeagueDetail | null>('league', null);
  const [leagueSuggested, setLeagueSuggested] = useCachedState<LeagueCountry | null>('league-suggested', null);
  const [leagueLoaded, setLeagueLoaded] = useCachedState('league-loaded', false);
  const gameModes = useGameModes();
  const { country } = useGame();
  const homeCountry = profile?.country_code?.toUpperCase();
  // The country the learn section is about: your profile's, or else the one you play in.
  const learnCountry = homeCountry ?? (country?.code?.toUpperCase() || undefined);
  const [countries, setCountries] = useCachedState<Country[]>('countries', []);
  useEffect(() => {
    loadCountries().then((list) => list.length && setCountries(list)).catch(() => {});
  }, [setCountries]);
  const countryName = (code: string | undefined) =>
    code ? shortRegionName(getCountryDisplayName(countries.find((c) => c.code === code) ?? country, locale)) : '';
  const survival = useSurvivalHint(homeCountry);
  const highscore = useMyHighscore(homeCountry);
  // Once you have a streak it takes the heart's place.
  const survivalBest = survival.best ? (
    <Text style={styles.survivalBest} accessibilityLabel={survival.bestLabel}>{survival.best}</Text>
  ) : undefined;
  const [inFlock, setInFlock] = useCachedState('in-flock', false);
  const [mainFlock, setMainFlock] = useCachedState<Flock | null>('main-flock', null);
  const [currentTrip, setCurrentTrip] = useCachedState<CurrentTrip | null>('current-trip', null);
  // 'checking' keeps the full page from flashing up before a first visit moves to Welcome.
  const [visit, setVisit] = useState<'checking' | 'welcomed' | 'returning'>('checking');

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        // Not when a link already opened another screen on top.
        if ((await isNewVisitor()) && navigation.isFocused()) {
          (navigation as any).replace('Welcome');
          return;
        }
        const welcomed = await sawOnboarding();
        if (!cancelled) setVisit(welcomed ? 'welcomed' : 'returning');
      })().catch(() => !cancelled && setVisit('returning'));
      return () => {
        cancelled = true;
      };
    }, [navigation])
  );

  const loadLeagueSummary = useCallback(async () => {
    try {
      const overview = await fetchLeagueOverview();
      const joined = (await pickMainLeague(overview.memberships))?.country;
      if (joined) {
        setLeagueSuggested(null);
        setLeagueDetail(await fetchLeague(joined.code));
      } else {
        setLeagueDetail(null);
        setLeagueSuggested(overview.suggested[0] ?? null);
      }
    } catch {
      // Offline: keep the card as it was.
    } finally {
      setLeagueLoaded(true);
    }
  }, []);

  const loadActiveJourney = useCallback(async () => {
    try {
      const storedCountry = await getStoredBirdrJourneyCountryCode();
      const journey = await findInProgressBirdrJourney([
        storedCountry,
        isAuthenticated && profileReady && profile?.country_code ? profile.country_code : null,
      ]);
      setActiveJourney(journey);
    } catch {
      // Offline: keep the one shown.
    }
  }, [profile?.country_code, profileReady, isAuthenticated]);

  useFocusEffect(
    useCallback(() => {
      loadUpdates(undefined, locale).then(setUpdates).catch(() => {});
      loadActiveJourney();
      void loadLeagueSummary();
      void loadCurrentTrip().then(setCurrentTrip);
      if (isAuthenticated) {
        listFlocks()
          .then(async (flocks) => {
            setInFlock(flocks.length > 0);
            setMainFlock(await pickMainFlock(flocks));
          })
          .catch(() => {});
      } else {
        setInFlock(false);
        setMainFlock(null);
      }
    }, [loadActiveJourney, loadLeagueSummary, locale, isAuthenticated])
  );

  useEffect(() => {
    if (!isAuthenticated) {
      setActiveJourney(null);
    }
    if (profileReady || !isAuthenticated) {
      loadActiveJourney();
    }
  }, [isAuthenticated, profileReady, profile?.country_code, loadActiveJourney]);

  const leagueToday = leagueDetail?.today;
  const needsCountdown = !!leagueToday && !leagueToday.played;

  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    if (!needsCountdown) return undefined;
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [needsCountdown]);

  const leagueCountry = leagueDetail?.country ?? leagueSuggested;
  const leagueCountryLabel = leagueCountry ? getCountryDisplayName(leagueCountry, locale) : '';
  const leagueTitle = leagueCountry
    ? `${leagueFlag(leagueCountry.code)} ${t('league_title_country', { country: leagueCountryLabel })}`.trim()
    : t('league');
  const leagueStatusLine = useMemo(() => {
    if (!leagueToday) {
      return leagueSuggested ? t('league_home_join_cta') : t('league_home_hint');
    }
    if (leagueToday.my_result) {
      const rank = leagueToday.my_result.rank;
      return rank
        ? t('league_home_played_rank', { score: leagueToday.my_result.score, rank })
        : t('league_points', { score: leagueToday.my_result.score });
    }
    const remaining = getChallengeTimeRemaining(leagueToday.closes_at, new Date(nowTick));
    return remaining
      ? t('league_home_play_now', { time: formatChallengeCountdown(remaining) })
      : t('league_home_hint');
  }, [leagueToday, leagueSuggested, nowTick, t]);


  const modes = modeVisibility({
    gamesPlayed: gameModes.gamesPlayed,
    showAll: gameModes.showAll,
    inLeague: !!leagueDetail,
    inFlock,
    hasJourney: !!activeJourney,
    playedSurvival: gameModes.playedSurvival,
    isAuthenticated,
    unlockSeen: gameModes.unlockSeen,
  });
  const modesLoading = !gameModes.ready || !leagueLoaded;
  const showUnlockBanner = gameModes.ready && modes.showUnlockBanner;

  // The unlock banner is a one-time moment: once seen, leaving home counts as dismissing it.
  const unlockBannerShownRef = useRef(false);
  unlockBannerShownRef.current = showUnlockBanner;
  const { markUnlockSeen } = gameModes;
  useFocusEffect(
    useCallback(
      () => () => {
        if (unlockBannerShownRef.current) markUnlockSeen();
      },
      [markUnlockSeen]
    )
  );

  const survivalCard = (
    <TouchableOpacity
      style={styles.survivalHeroButton}
      onPress={() => navigation.navigate('SurvivalStart')}
      testID="home.survival"
      accessibilityLabel={[t('survival'), survival.best ? survival.bestLabel : '', survival.leader ?? t('survival_home_hint')].filter(Boolean).join(', ')}
    >
      {survivalBest ? (
        <Text style={[styles.survivalBest, styles.survivalBestOnDark]}>{survival.best}</Text>
      ) : (
        <AppIcon name="survival" color="#fff" />
      )}
      <View style={styles.journeyHeroText}>
        <Text style={styles.journeyHeroLevel} numberOfLines={2}>
          {t('survival')}
        </Text>
        <Text style={styles.survivalHeroHint} numberOfLines={3}>
          {survival.leader ?? t('survival_home_hint')}
        </Text>
      </View>
    </TouchableOpacity>
  );

  const goLeague = () =>
    navigation.navigate('League', leagueCountry ? { countryCode: leagueCountry.code } : undefined);

  const leagueCard = (
    <TouchableOpacity
      style={styles.leagueHeroButton}
      onPress={goLeague}
      testID="home.league"
      accessibilityLabel={`${leagueTitle}, ${leagueStatusLine}`}
    >
      <AppIcon name={leagueToday?.played ? 'star' : 'trophy'} color="#fff" />
      <View style={styles.journeyHeroText}>
        <Text style={styles.journeyHeroLevel} numberOfLines={2}>
          {leagueTitle}
        </Text>
        <Text style={styles.survivalHeroHint} numberOfLines={2}>
          {leagueStatusLine}
        </Text>
      </View>
    </TouchableOpacity>
  );


  const startCard = (
    <TouchableOpacity
      style={styles.startHeroButton}
      onPress={() => navigation.navigate('Start')}
      testID="home.startNewGame"
      accessibilityLabel={t('start_new_game')}
    >
      <GameArtImage
        source={getStartGameImage(visualStyle)}
        style={styles.startHeroImage}
        resizeMode="contain"
      />
      <View style={styles.startHeroText}>
        <Text style={styles.startHeroTitle}>{t('start_new_game')}</Text>
        <Text style={styles.startHeroHint}>{t('start_game_home_hint')}</Text>
      </View>
    </TouchableOpacity>
  );

  if (visit === 'checking') return <View style={styles.container} />;

  // Until the first finished game, someone who came through Welcome gets one thing to do.
  const newcomer =
    visit === 'welcomed' && gameModes.gamesPlayed === 0 && !gameModes.showAll && !leagueDetail && !activeJourney;

  // A trip you opened gets its own tab next to home.
  const trip = !newcomer && TRIP_LOCALES.includes(locale) ? currentTrip : null;
  const tripTab = trip?.tab === 'trip';
  const changeTrip = (value: CurrentTrip | null) => {
    setCurrentTrip(value);
    void saveCurrentTrip(value);
  };
  const dashboard = !newcomer && !modesLoading && modes.dashboard;
  const language = (profile?.language?.trim() || locale).toLowerCase();
  // A challenge you are busy with stays on home, whichever country the Learn section shows.
  const challengeCard = activeJourney ? (
    <ChallengeCard
      key={activeJourney.country.code}
      countryCode={activeJourney.country.code}
      countryName={countryName(activeJourney.country.code)}
    />
  ) : null;
  // The Learn country's own card already shows a challenge of that country.
  const otherChallengeCard = activeJourney?.country.code === learnCountry ? null : challengeCard;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {softUpdate.available && softUpdate.storeLabel && (
        <View style={styles.softUpdateCard}>
          <View style={styles.softUpdateText}>
            <Text style={styles.softUpdateTitle}>{t('update_available_title')}</Text>
            <Text style={styles.softUpdateMessage}>
              {t('update_available_message', { version: softUpdate.storeLabel })}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.softUpdateButton}
            onPress={() => Linking.openURL(softUpdate.storeUrl)}
            testID="home.updateAvailable"
            accessibilityRole="button"
            accessibilityLabel={t('update_available_button')}
          >
            <Text style={styles.softUpdateButtonText}>{t('update_available_button')}</Text>
          </TouchableOpacity>
        </View>
      )}
      {!isAuthenticated && !newcomer && (
        <View style={styles.signUpSection}>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => navigation.navigate('Login')}
          >
            <Text style={styles.primaryButtonText}>{t('sign_up')}</Text>
          </TouchableOpacity>
          <Text style={styles.signUpSubtext}>{t('sign_up_track_progress')}</Text>
        </View>
      )}
      {showUnlockBanner && (
        <View style={styles.unlockBanner} testID="home.modesUnlocked">
          <Text style={styles.unlockBannerText}>{t('game_modes_unlocked')}</Text>
          <TouchableOpacity
            onPress={markUnlockSeen}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={t('close')}
          >
            <Text style={styles.unlockBannerClose}>✕</Text>
          </TouchableOpacity>
        </View>
      )}
      {trip && (
        <HomeSwitch
          tab={trip.tab}
          homeLabel={`${homeCountry ? `${leagueFlag(homeCountry)} ` : ''}${t('home_tab_home')}`}
          tripLabel={`${tripFlag(trip.country)} ${t('home_tab_trip')}`}
          onChange={(tab) => changeTrip({ ...trip, tab })}
        />
      )}
      {trip && tripTab ? (
        <TripSection
          country={trip.country}
          onSwitch={(code) => changeTrip({ country: code, tab: 'trip' })}
          onRemove={() => changeTrip(null)}
        />
      ) : (
        <>
      <SectionHeader
        title={countryName(learnCountry) || t('home_learn')}
        aside={learnCountry ? <HomeCountryShortcut countryCode={learnCountry} /> : null}
      />
      <CourseCard
        countryCode={learnCountry}
        beside={challengeCard}
        fallback={
          <>
          {learnCountry ? (
            <ChallengeCard countryCode={learnCountry} countryName={countryName(learnCountry)} />
          ) : (
            <TouchableOpacity
              style={[styles.journeyHeroButton, styles.learnLast]}
              onPress={() => navigation.navigate('BirdrJourneyIntro')}
              testID="home.birdrJourney"
              accessibilityLabel={`${t('country_challenge')}, ${t('country_challenge_new_improved')}`}
            >
              <GameArtImage source={getMoodImage('success', visualStyle)} style={styles.journeyNewHeroImage} resizeMode="contain" />
              <View style={styles.journeyHeroText}>
                <Text style={styles.journeyHeroLevel} numberOfLines={2}>{t('country_challenge')}</Text>
                <Text style={styles.journeyHeroHint} numberOfLines={2}>{t('country_challenge_new_improved')}</Text>
              </View>
            </TouchableOpacity>
          )}
          {otherChallengeCard}
          </>
        }
      />
      {!newcomer && !trip && TRIP_LOCALES.includes(locale) && (
        <TouchableOpacity
          style={[styles.outlineCard, styles.learnLast]}
          onPress={() => navigation.navigate('TripList')}
          testID="home.trips"
          accessibilityRole="button"
          accessibilityLabel={`${t('trip_title')}, ${t('trip_home_hint')}`}
        >
          <AppIcon name="trip" />
          <View style={styles.journeyHeroText}>
            <Text style={styles.outlineCardTitle}>{t('trip_title')}</Text>
            <Text style={styles.outlineCardHint}>{t('trip_home_hint')}</Text>
          </View>
        </TouchableOpacity>
      )}
      <SectionHeader title={t('home_practise')} />
      {dashboard ? (
        <View style={styles.tileStack}>
          <DashTile
            wide
            icon="play"
            title={t('home_quick_game')}
            tone="brown"
            art={<GameArtImage source={getStartGameImage(visualStyle)} style={styles.quickGameImage} resizeMode="contain" />}
            hint={t('start_game_home_hint')}
            onPress={() => navigation.navigate('Start')}
            testID="home.startNewGame"
          />
          {isAuthenticated && gameModes.showMenuExtras ? (
            <TrickyTile countryCode={homeCountry} language={language} />
          ) : null}
        </View>
      ) : (
        <>
          {!newcomer && isAuthenticated && gameModes.showMenuExtras && (
            <TrickyBirdsCard countryCode={homeCountry} language={language} />
          )}
          {startCard}
        </>
      )}
      {dashboard && isAuthenticated && homeCountry ? <MonthBirdsCard countryCode={homeCountry} /> : null}
      {newcomer ? (
        <TouchableOpacity
          style={styles.ghostButton}
          onPress={() => navigation.navigate('Welcome' as never)}
          testID="home.checkLevel"
        >
          <Text style={styles.ghostButtonText}>{t('onb_check_level')}</Text>
        </TouchableOpacity>
      ) : (
        <>
      {!modesLoading && (modes.survival === 'full' || modes.league === 'full' || modes.flocks === 'full') && (
        <SectionHeader title={t('home_compete')} />
      )}
      <View style={styles.secondaryHeroColumn}>
        {modesLoading ? (
          <View style={styles.secondaryLoadingWrap}>
            <ActivityIndicator size="small" color={colors.primary[500]} />
          </View>
        ) : (
          <>
            {dashboard ? (
              <>
                {modes.league === 'full' && leagueCard}
                {mainFlock && modes.flocks === 'full' ? <FlockHomeCard flock={mainFlock} /> : null}
                {modes.flocks === 'full' && !mainFlock ? (
                  <DashTile
                    wide
                    icon="flock"
                    title={t('flocks')}
                    hint={t('flocks_home_my_cta')}
                    onPress={() => navigation.navigate(isAuthenticated ? 'FlockList' : 'FlockIntro')}
                    testID="home.flocks"
                  />
                ) : null}
                <View style={styles.tileRow}>
                  {modes.survival === 'full' && (
                    <DashTile
                      icon="survival"
                      title={t('survival')}
                      art={survivalBest}
                      hint={survival.leader}
                      onPress={() => navigation.navigate('SurvivalStart')}
                      testID="home.survival"
                    />
                  )}
                  <DashTile
                    icon="trophy"
                    title={t('home_highscores')}
                    art={highscore ? <Text style={styles.survivalBest}>#{highscore.rank}</Text> : undefined}
                    hint={highscore ? `${leagueFlag(homeCountry)} ${t(highscore.play_level)} · ${highscore.length}` : undefined}
                    onPress={() =>
                      navigation.navigate(
                        'Scores',
                        homeCountry
                          ? {
                              countryCode: homeCountry,
                              ...(highscore && {
                                playLevel: highscore.play_level,
                                length: String(highscore.length),
                                media: highscore.media,
                              }),
                            }
                          : undefined
                      )
                    }
                    testID="home.highscores"
                  />
                </View>
              </>
            ) : (
              <>
                {modes.survival === 'full' && survivalCard}
                {modes.league === 'full' && leagueCard}
                {modes.flocks === 'full' && mainFlock ? <FlockHomeCard flock={mainFlock} /> : null}
                {modes.flocks === 'full' && !mainFlock && (
                  <TouchableOpacity
                    style={styles.outlineCard}
                    onPress={() => navigation.navigate(isAuthenticated ? 'FlockList' : 'FlockIntro')}
                    testID="home.flocks"
                    accessibilityRole="button"
                    accessibilityLabel={`${t('flocks')}, ${t('flocks_home_my_cta')}`}
                  >
                    <AppIcon name="flock" />
                    <View style={styles.journeyHeroText}>
                      <Text style={styles.outlineCardTitle}>{t('flocks')}</Text>
                      <Text style={styles.outlineCardHint}>{t('flocks_home_my_cta')}</Text>
                    </View>
                  </TouchableOpacity>
                )}
              </>
            )}
          </>
        )}
      </View>
      {newcomer || (!modesLoading && modes.hasLocked) ? (
        <View style={styles.lockedNote}>
          {modes.hasLocked && (
            <Text style={styles.lockedText}>
              {t(
                modes.survival === 'locked' && modes.league === 'locked' && modes.flocks === 'locked'
                  ? 'home_locked_all'
                  : 'home_locked_more'
              )}
            </Text>
          )}
          <TouchableOpacity
            style={styles.showAllLink}
            onPress={() => gameModes.setShowAll(true)}
            testID="home.showAllModes"
            accessibilityRole="button"
          >
            <Text style={styles.showAllLinkText}>{t('show_all_game_modes')}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
        </>
      )}
        </>
      )}
      {!newcomer && (
        <>
      <FeedbackForm />
      {updates.length > 0 && (
        <UpdateListItemCard
          update={updates[0]}
          readMoreLabel={t('read_more')}
          style={styles.homeUpdateCard}
          onPress={() => navigation.navigate('UpdateDetail', { updateId: updates[0].id })}
        />
      )}
      <TouchableOpacity
        style={styles.ghostButton}
        onPress={() => navigation.navigate('Updates')}
      >
        <Text style={styles.ghostButtonText}>{t('more_updates')}</Text>
      </TouchableOpacity>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  content: {
    padding: 24,
    paddingTop: 16,
  },
  softUpdateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.primary[50],
    borderWidth: 1,
    borderColor: colors.primary[300],
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  softUpdateText: {
    flex: 1,
    minWidth: 0,
  },
  softUpdateTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.primary[800],
    marginBottom: 2,
  },
  softUpdateMessage: {
    fontSize: 14,
    color: colors.primary[700],
    lineHeight: 20,
  },
  softUpdateButton: {
    backgroundColor: colors.primary[600],
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  softUpdateButtonText: {
    color: colors.primary[50],
    fontSize: 15,
    fontWeight: '600',
  },
  signUpSection: {
    marginBottom: 24,
  },
  signUpSubtext: {
    fontSize: 14,
    color: colors.primary[600],
    textAlign: 'center',
    marginTop: 8,
  },
  primaryButton: {
    backgroundColor: colors.primary[500],
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 12,
  },
  primaryButtonText: {
    color: colors.primary[50],
    fontSize: 16,
    fontWeight: '600',
  },
  startHeroButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: colors.primary[500],
    paddingVertical: 18,
    paddingHorizontal: 18,
    borderRadius: 999,
    marginBottom: 12,
    borderWidth: 2,
    borderColor: colors.primary[400],
  },
  quickGameImage: { width: 72, height: 72 },
  survivalBest: { fontSize: 40, lineHeight: 48, minWidth: 56, textAlign: 'center', fontWeight: '800', color: colors.primary[800] },
  survivalBestOnDark: { color: '#fff' },
  startHeroImage: {
    width: 88,
    height: 88,
  },
  startHeroText: {
    flex: 1,
    minWidth: 0,
  },
  startHeroTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.primary[50],
    lineHeight: 28,
    marginBottom: 4,
  },
  startHeroHint: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary[100],
    lineHeight: 20,
  },
  secondaryHeroColumn: {
    width: '100%',
    gap: 12,
    marginBottom: 12,
  },
  secondaryLoadingWrap: {
    width: '100%',
    paddingVertical: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  journeyHeroButton: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.secondary[700],
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.secondary[400],
  },
  journeyHeroText: {
    flex: 1,
    minWidth: 0,
  },
  journeyHeroCountry: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary[100],
  },
  journeyHeroLevel: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.primary[50],
    lineHeight: 22,
    marginBottom: 2,
  },
  journeyHeroHint: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary[300],
    lineHeight: 20,
  },
  journeyNewHeroImage: {
    width: 56,
    height: 56,
  },
  survivalHeroButton: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.primary[700],
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.primary[400],
  },
  leagueHeroButton: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.primary[900],
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#f59e0b',
  },
  leagueHeroEmoji: {
    width: 56,
    fontSize: 40,
    textAlign: 'center',
  },
  survivalHeroHint: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary[200],
    lineHeight: 20,
  },
  unlockBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#f59e0b',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  unlockBannerText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: '#78350f',
    lineHeight: 20,
  },
  unlockBannerClose: {
    fontSize: 16,
    fontWeight: '700',
    color: '#8A4A12',
  },
  sectionHeaderText: { flex: 1 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.primary[800],
  },
  outlineCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.secondary[300],
  },
  outlineCardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.primary[800],
    lineHeight: 22,
    marginBottom: 2,
  },
  outlineCardHint: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary[700],
    lineHeight: 20,
  },
  learnLast: {
    marginBottom: 12,
  },
  tileStack: { gap: 10, marginBottom: 14 },
  tileRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  lockedNote: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.secondary[200],
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingTop: 12,
    marginBottom: 12,
    alignItems: 'center',
  },
  lockedText: {
    fontSize: 14,
    color: colors.primary[800],
    textAlign: 'center',
    lineHeight: 20,
  },
  showAllLink: {
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 4,
  },
  showAllLinkText: {
    color: colors.primary[600],
    fontSize: 15,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  ghostButton: {
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 8,
  },
  ghostButtonText: {
    color: colors.primary[500],
    fontSize: 16,
  },
  homeUpdateCard: {
    marginVertical: 12,
    marginBottom: 4,
  },
});
