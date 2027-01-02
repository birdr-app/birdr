import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import {
  createBirdrJourneyPlayer,
  findBirdrJourneys,
  getStoredBirdrJourneyPlayerToken,
  startBirdrJourney,
  type BirdrJourneyListItem,
  type JourneyLevel,
} from '../api/birdrJourney';
import { getMoodImage } from '../constants/birdrMoodImages';
import { useAuth } from '../context/AuthContext';
import { useGame } from '../context/GameContext';
import { useVisualStyle } from '../context/VisualStyleContext';
import { getChallengeCountryName } from '../i18n/countryNames';
import { useTranslation } from '../i18n/TranslationContext';
import { pickCountryJourney } from '../lib/countryJourney';
import { leagueFlag } from '../lib/league';
import { runBirdrJourneyPushOnboarding } from '../lib/notifications';
import { colors } from '../theme';
import { BirdrLevelImage } from './BirdrLevelImage';
import { GameArtImage } from './GameArtImage';
import { useCachedState } from '../lib/homeCache';

function levelTitle(
  level: { title: string; title_nl?: string } | null | undefined,
  locale: string
): string {
  if (!level) return '';
  if (locale === 'nl' && level.title_nl?.trim()) return level.title_nl;
  return level.title;
}

/** The Country challenge of one country: where you are in it, or one tap to start it. */
export function ChallengeCard({ countryCode, countryName }: { countryCode: string; countryName: string }) {
  const navigation = useNavigation<any>();
  const { t, locale } = useTranslation();
  const { isAuthenticated } = useAuth();
  const { language } = useGame();
  const { visualStyle } = useVisualStyle();
  const [found, setFound] = useCachedState<{ country: string; journey: BirdrJourneyListItem | null } | null>(`challenge:${countryCode}`, null);
  const [starting, setStarting] = useState(false);

  // Read again on every visit: a level may just have been finished.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      findBirdrJourneys().then((journeys) => {
        if (!cancelled) setFound({ country: countryCode, journey: pickCountryJourney(journeys, countryCode) });
      });
      return () => {
        cancelled = true;
      };
    }, [countryCode, isAuthenticated])
  );

  if (found?.country !== countryCode) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="small" color={colors.primary[500]} />
      </View>
    );
  }
  const { journey } = found;
  const open = (code: string) => navigation.navigate('BirdrJourneyProgress', { countryCode: code });
  const start = async () => {
    setStarting(true);
    try {
      // A guest needs a player to hang the challenge on.
      if (!isAuthenticated && !(await getStoredBirdrJourneyPlayerToken())) {
        await createBirdrJourneyPlayer('Guest', language || 'en');
      }
      await runBirdrJourneyPushOnboarding();
      await startBirdrJourney(countryCode);
      open(countryCode);
    } catch (e: unknown) {
      Alert.alert(t('country_challenge'), e instanceof Error ? e.message : t('failed_load'));
    } finally {
      setStarting(false);
    }
  };

  if (journey) {
    const title = levelTitle(journey.current_level, locale) || t('country_challenge');
    const name = getChallengeCountryName(journey.country, locale);
    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => open(journey.country.code)}
        testID="home.birdrJourneyContinue"
        accessibilityLabel={`${t('country_challenge')}, ${title}, ${name}`}
      >
        <BirdrLevelImage
          iconUrl={journey.current_level?.icon_url}
          sequence={journey.current_level?.sequence}
          variant="current"
          size={56}
          framed={false}
        />
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={2}>{title}</Text>
          <Text style={styles.hint} numberOfLines={1}>{`${leagueFlag(journey.country.code)} ${name}`.trim()}</Text>
        </View>
      </TouchableOpacity>
    );
  }
  return (
    <TouchableOpacity
      style={styles.card}
      onPress={start}
      disabled={starting}
      accessibilityRole="button"
      testID="home.birdrJourney"
    >
      <GameArtImage source={getMoodImage('success', visualStyle)} style={styles.image} resizeMode="contain" />
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={2}>{t('country_challenge')}</Text>
        <Text style={styles.hint} numberOfLines={2}>{t('home_start_challenge', { country: countryName })}</Text>
      </View>
      {starting ? <ActivityIndicator color="#fff" /> : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  loading: { width: '100%', paddingVertical: 20, alignItems: 'center' },
  card: {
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
    marginBottom: 12,
  },
  image: { width: 56, height: 56 },
  text: { flex: 1, minWidth: 0 },
  title: { fontSize: 18, fontWeight: '700', color: colors.primary[50], lineHeight: 22, marginBottom: 2 },
  hint: { fontSize: 14, fontWeight: '600', color: colors.primary[100] },
});
