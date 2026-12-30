import React, { useCallback, useState, useEffect, useMemo, useRef } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Linking, ActivityIndicator, Image } from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { useProfile } from '../context/ProfileContext';
import { useTranslation } from '../i18n/TranslationContext';
import { getChallengeCountryName, getCountryDisplayName } from '../i18n/countryNames';
import { loadUpdates, UpdateListItem } from '../api/updates';
import { UpdateListItemCard } from '../components/UpdateListItemCard';
import {
  findInProgressBirdrJourney,
  getStoredBirdrJourneyCountryCode,
  type BirdrJourneyListItem,
} from '../api/birdrJourney';
import { BirdrLevelImage } from '../components/BirdrLevelImage';
import { GameArtImage } from '../components/GameArtImage';
import { colors } from '../theme';
import { getMoodImage } from '../constants/birdrMoodImages';
import { getStartGameImage, getSurvivalImage } from '../constants/birdrFlockImages';
import { useVisualStyle } from '../context/VisualStyleContext';
import { useGameModes } from '../context/GameModesContext';
import { modeVisibility } from '../game/gameModes';
import { FeedbackForm } from '../components/FeedbackForm';
import { isNewVisitor, sawOnboarding } from '../lib/onboarding';
import { useSoftUpdateAvailable } from '../hooks/useSoftUpdateAvailable';
import { fetchLeague, fetchLeagueOverview, pickMainLeague, type LeagueCountry, type LeagueDetail } from '../api/league';
import { leagueFlag } from '../lib/league';
import {
  formatChallengeCountdown,
  getChallengeTimeRemaining,
} from '../utils/challengeCountdown';

function levelTitle(
  level: { title: string; title_nl?: string } | null | undefined,
  locale: string
): string {
  if (!level) return '';
  if (locale === 'nl' && level.title_nl?.trim()) return level.title_nl;
  return level.title;
}

type RootStackParamList = {
  Home: undefined;
  Start: undefined;
  Scores: undefined;
  BirdrJourneyIntro: undefined;
  BirdrJourneyProgress: { countryCode: string };
  Course: undefined;
  Courses: undefined;
  Updates: undefined;
  UpdateDetail: { updateId: number };
  Help: undefined;
  Login: undefined;
  SurvivalStart: undefined;
  SurvivalScores: { countryCode?: string } | undefined;
  League: { countryCode?: string } | undefined;
};

function ModeTile({
  label,
  art,
  tileStyle,
  onPress,
  testID,
}: {
  label: string;
  art: React.ReactNode;
  tileStyle: object;
  onPress: () => void;
  testID: string;
}) {
  return (
    <TouchableOpacity
      style={[styles.modeTile, tileStyle]}
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {art}
      <Text style={styles.modeTileLabel} numberOfLines={2}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export function HomeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList, 'Home'>>();
  const { t, locale } = useTranslation();
  const { visualStyle } = useVisualStyle();
  const { isAuthenticated } = useAuth();
  const { profile, ready: profileReady } = useProfile();
  const softUpdate = useSoftUpdateAvailable();
  const [updates, setUpdates] = useState<UpdateListItem[]>([]);
  const [activeJourney, setActiveJourney] = useState<BirdrJourneyListItem | null>(null);
  const [journeyLoading, setJourneyLoading] = useState(true);
  const [leagueDetail, setLeagueDetail] = useState<LeagueDetail | null>(null);
  const [leagueSuggested, setLeagueSuggested] = useState<LeagueCountry | null>(null);
  const [leagueLoaded, setLeagueLoaded] = useState(false);
  const gameModes = useGameModes();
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
      setLeagueDetail(null);
      setLeagueSuggested(null);
    } finally {
      setLeagueLoaded(true);
    }
  }, []);

  const loadActiveJourney = useCallback(async () => {
    setJourneyLoading(true);
    try {
      const storedCountry = await getStoredBirdrJourneyCountryCode();
      const journey = await findInProgressBirdrJourney([
        storedCountry,
        isAuthenticated && profileReady && profile?.country_code ? profile.country_code : null,
      ]);
      setActiveJourney(journey);
    } catch {
      setActiveJourney(null);
    } finally {
      setJourneyLoading(false);
    }
  }, [profile?.country_code, profileReady, isAuthenticated]);

  useFocusEffect(
    useCallback(() => {
      loadUpdates(undefined, locale).then(setUpdates).catch(() => {});
      loadActiveJourney();
      void loadLeagueSummary();
    }, [loadActiveJourney, loadLeagueSummary, locale])
  );

  useEffect(() => {
    if (!isAuthenticated) {
      setActiveJourney(null);
    }
    if (profileReady || !isAuthenticated) {
      loadActiveJourney();
    }
  }, [isAuthenticated, profileReady, profile?.country_code, loadActiveJourney]);

  const goJourneyProgress = () => {
    if (!activeJourney?.country?.code) return;
    navigation.navigate('BirdrJourneyProgress', { countryCode: activeJourney.country.code });
  };

  const countryCode = activeJourney?.country?.code ?? '';
  const countryLabel = activeJourney?.country
    ? getChallengeCountryName(activeJourney.country, locale)
    : '';
  const flag = leagueFlag(countryCode);
  const currentLevelTitle = levelTitle(activeJourney?.current_level, locale);
  // The beginners course is written in Dutch, so only the Dutch app offers it for now.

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
      accessibilityLabel={`${t('survival')}, ${t('survival_home_hint')}`}
    >
      <GameArtImage source={getSurvivalImage(visualStyle)} style={styles.journeyNewHeroImage} resizeMode="contain" />
      <View style={styles.journeyHeroText}>
        <Text style={styles.journeyHeroLevel} numberOfLines={2}>
          {t('survival')}
        </Text>
        <Text style={styles.survivalHeroHint} numberOfLines={2}>
          {t('survival_home_hint')}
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
      <Text style={styles.leagueHeroEmoji}>{leagueToday?.played ? '⭐' : '🏆'}</Text>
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


  if (visit === 'checking') return <View style={styles.container} />;

  // Until the first finished game, someone who came through Welcome gets one thing to do.
  const newcomer =
    visit === 'welcomed' && gameModes.gamesPlayed === 0 && !gameModes.showAll && !leagueDetail && !activeJourney;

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

      {newcomer ? (
        <>
          <TouchableOpacity
            style={styles.ghostButton}
            onPress={() => navigation.navigate('Welcome' as never)}
            testID="home.checkLevel"
          >
            <Text style={styles.ghostButtonText}>{t('onb_check_level')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.showAllLink}
            onPress={() => gameModes.setShowAll(true)}
            testID="home.showAllModes"
            accessibilityRole="button"
          >
            <Text style={styles.showAllLinkText}>{t('show_all_game_modes')}</Text>
          </TouchableOpacity>
        </>
      ) : (
        <>
      <View style={styles.secondaryHeroColumn}>
        {journeyLoading ? (
          <View style={styles.secondaryLoadingWrap}>
            <ActivityIndicator size="small" color={colors.primary[500]} />
          </View>
        ) : activeJourney ? (
          <TouchableOpacity
            style={styles.journeyHeroButton}
            onPress={goJourneyProgress}
            testID="home.birdrJourneyContinue"
            accessibilityLabel={`${t('country_challenge')}, ${currentLevelTitle}, ${countryLabel}`}
          >
            <BirdrLevelImage
              iconUrl={activeJourney.current_level?.icon_url}
              sequence={activeJourney.current_level?.sequence}
              variant="current"
              size={56}
              framed={false}
            />
            <View style={styles.journeyHeroText}>
              <Text style={styles.journeyHeroLevel} numberOfLines={2}>
                {currentLevelTitle || t('country_challenge')}
              </Text>
              <Text style={styles.journeyHeroCountry} numberOfLines={1}>
                {flag ? `${flag} ` : ''}{countryLabel}
              </Text>
            </View>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.journeyHeroButton}
            onPress={() => navigation.navigate('BirdrJourneyIntro')}
            testID="home.birdrJourney"
            accessibilityLabel={`${t('country_challenge')}, ${t('country_challenge_new_improved')}`}
          >
            <GameArtImage source={getMoodImage('success', visualStyle)} style={styles.journeyNewHeroImage} resizeMode="contain" />
            <View style={styles.journeyHeroText}>
              <Text style={styles.journeyHeroLevel} numberOfLines={2}>
                {t('country_challenge')}
              </Text>
              <Text style={styles.journeyHeroHint} numberOfLines={2}>
                {t('country_challenge_new_improved')}
              </Text>
            </View>
          </TouchableOpacity>
        )}

        {modesLoading ? (
          <View style={styles.secondaryLoadingWrap}>
            <ActivityIndicator size="small" color={colors.primary[500]} />
          </View>
        ) : (
          <>
            {modes.survival === 'full' && survivalCard}
            {modes.league === 'full' && leagueCard}
            {modes.hasTiles && (
              <View style={styles.moreModes}>
                <Text style={styles.moreModesTitle}>{t('more_ways_to_play')}</Text>
                <View style={styles.modeTileRow}>
                  {modes.survival === 'tile' && (
                    <ModeTile
                      testID="home.survivalTile"
                      label={t('survival')}
                      tileStyle={styles.survivalTile}
                      art={<GameArtImage source={getSurvivalImage(visualStyle)} style={styles.modeTileImage} resizeMode="contain" />}
                      onPress={() => navigation.navigate('SurvivalStart')}
                    />
                  )}
                  {modes.league === 'tile' && (
                    <ModeTile
                      testID="home.leagueTile"
                      label={t('league')}
                      tileStyle={styles.leagueTile}
                      art={<Text style={styles.modeTileEmoji}>🏆</Text>}
                      onPress={goLeague}
                    />
                  )}
                </View>
                {modes.stage === 'beginner' && (
                  <TouchableOpacity
                    style={styles.showAllLink}
                    onPress={() => gameModes.setShowAll(true)}
                    testID="home.showAllModes"
                    accessibilityRole="button"
                  >
                    <Text style={styles.showAllLinkText}>{t('show_all_game_modes')}</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </>
        )}
      </View>
      <TouchableOpacity
        style={styles.coursesLink}
        onPress={() => navigation.navigate('Courses')}
        testID="home.courses"
        accessibilityRole="button"
        accessibilityLabel={`${t('courses_title')} (${t('beta')}): ${t('courses_home_hint')}`}
      >
        <View style={styles.coursesLinkBody}>
          <Text style={styles.coursesLinkText} numberOfLines={1}>
            <Text style={styles.coursesLinkTitle}>{t('courses_title')}</Text>
            {'  ·  '}
            {t('courses_home_hint')}
          </Text>
          <View style={styles.coursesBeta}>
            <Text style={styles.coursesBetaText}>{t('beta')}</Text>
          </View>
        </View>
        <Text style={styles.coursesLinkChevron}>›</Text>
      </TouchableOpacity>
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
  coursesLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 14,
    marginBottom: 12,
    borderRadius: 12,
    backgroundColor: colors.primary[200],
  },
  coursesLinkBody: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  coursesBeta: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: colors.primary[500],
  },
  coursesBetaText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: '#fff',
  },
  coursesLinkText: {
    flexShrink: 1,
    fontSize: 14,
    color: colors.primary[700],
  },
  coursesLinkTitle: {
    fontWeight: '700',
    color: colors.primary[800],
  },
  coursesLinkChevron: {
    fontSize: 20,
    color: colors.primary[400],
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
  moreModes: {
    width: '100%',
    marginTop: 4,
  },
  moreModesTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.primary[700],
    marginBottom: 8,
  },
  modeTileRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modeTile: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.primary[400],
  },
  survivalTile: {
    backgroundColor: colors.primary[700],
  },
  leagueTile: {
    backgroundColor: colors.primary[900],
    borderColor: '#f59e0b',
  },
  modeTileImage: {
    width: 40,
    height: 40,
  },
  modeTileEmoji: {
    fontSize: 30,
    lineHeight: 40,
    textAlign: 'center',
  },
  modeTileLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary[50],
    textAlign: 'center',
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
