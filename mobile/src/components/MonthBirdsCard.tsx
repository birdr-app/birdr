import React, { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import * as playerApi from '../api/player';
import { fetchBirdsThisMonth, startMonthPractice, type BirdsThisMonth } from '../api/practice';
import { useGame } from '../context/GameContext';
import { getCountryDisplayName } from '../i18n/countryNames';
import { useTranslation } from '../i18n/TranslationContext';
import { leagueFlag } from '../lib/league';
import { colors } from '../theme';
import { Bar } from './TripParts';
import { useCachedState } from '../lib/homeCache';

/** A practice asks this many birds at most (PRACTICE_LENGTH on the server). */
const ROUND = 20;

/** How many of this month's birds at home you know, and a drill on the rest. Nothing without data. */
export function MonthBirdsCard({ countryCode }: { countryCode: string }) {
  const navigation = useNavigation<any>();
  const { t, locale } = useTranslation();
  const { loadGame, setGame, setPlayer } = useGame();
  const [data, setData] = useCachedState<BirdsThisMonth | null>(`month:${countryCode}`, null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      fetchBirdsThisMonth(countryCode)
        .then((response) => !cancelled && setData(response))
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [countryCode])
  );

  if (!data?.total || data.country !== countryCode) return null;
  const month = new Date(2000, data.month - 1, 1).toLocaleString(locale, { month: 'long' });
  const left = data.total - data.known;

  const practise = async () => {
    setStarting(true);
    setError(null);
    try {
      const result = await startMonthPractice(countryCode);
      const player = await playerApi.getPlayer(result.player_token);
      if (player) setPlayer(player);
      const game = await loadGame(result.game.token);
      if (game) {
        setGame(game);
        navigation.navigate('GamePlay');
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t('failed_load'));
    } finally {
      setStarting(false);
    }
  };

  return (
    <View style={styles.card} testID="home.monthBirds">
      <Text style={styles.title}>{t('home_month_title')}</Text>
      <Text style={styles.hint}>
        {leagueFlag(countryCode)} {t('home_month_where', { country: getCountryDisplayName({ code: countryCode, name: data.country_name }, locale), month })}
      </Text>
      <Text style={styles.text}>{t('home_month_known', { known: data.known, total: data.total })}</Text>
      <Bar value={data.known} total={data.total} />
      <TouchableOpacity style={styles.button} onPress={practise} disabled={starting} accessibilityRole="button" testID="home.monthBirds.start">
        {starting ? (
          <ActivityIndicator color={colors.primary[800]} />
        ) : (
          <Text style={styles.buttonText}>{!left ? t('home_month_again') : left > ROUND ? t('home_month_practise_some', { count: ROUND }) : t('home_month_practise', { count: left })}</Text>
        )}
      </TouchableOpacity>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.secondary[200], padding: 14, gap: 8, marginBottom: 14 },
  title: { fontSize: 18, fontWeight: '800', color: colors.primary[800] },
  hint: { fontSize: 14, color: colors.primary[700], marginTop: -6 },
  text: { fontSize: 16, color: colors.primary[800] },
  button: { borderRadius: 12, borderWidth: 2, borderColor: colors.secondary[200], paddingVertical: 12, alignItems: 'center' },
  buttonText: { fontSize: 16, fontWeight: '700', color: colors.primary[800] },
  error: { color: colors.error[500], fontSize: 14 },
});
