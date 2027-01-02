import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { Trip, TripLocalState } from '../api/trip';
import { useTranslation } from '../i18n/TranslationContext';
import { testBirds, TESTS_OPEN_AT, weakGroups, type TestMode } from '../lib/tripTest';
import { colors } from '../theme';
import { Bar, tripStyles } from './TripParts';

/** Share of the trip's own birds you know, and how many more open the tests. */
export function testsProgress(trip: Trip, known: Set<string>) {
  const birds = testBirds(trip);
  const have = birds.filter((c) => known.has(c)).length;
  const missing = Math.max(0, Math.ceil(birds.length * TESTS_OPEN_AT) - have);
  return { have, total: birds.length, missing, open: birds.length > 0 && missing === 0 };
}

/** "Check yourself": the harder games with trip birds only, and the weak spots. */
export function TripChecks({
  country,
  trip,
  local,
  known,
}: {
  country: string;
  trip: Trip;
  local: TripLocalState;
  known: Set<string>;
}) {
  const navigation = useNavigation<any>();
  const { t } = useTranslation();
  const [anyway, setAnyway] = useState(false);
  const progress = testsProgress(trip, known);
  const start = (mode: TestMode) => navigation.navigate('TripTest', { country, mode });
  const weak = weakGroups(trip, known, local.shaky);
  if (!progress.total) return null;

  if (!progress.open && !anyway) {
    return (
      <View style={styles.locked} testID="trip.checks.locked">
        <Text style={tripStyles.sectionTitle}>🔒 {t('trip_checks_title')}</Text>
        <Text style={tripStyles.small}>{t('trip_checks_locked', { count: progress.missing })}</Text>
        <Bar value={progress.have} total={progress.have + progress.missing} />
        <TouchableOpacity style={tripStyles.linkButton} onPress={() => setAnyway(true)} accessibilityRole="button" testID="trip.checks.anyway">
          <Text style={tripStyles.linkButtonText}>{t('trip_checks_anyway')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const rows: { mode: TestMode; icon: string; title: string; hint: string }[] = [
    { mode: 'type', icon: '⌨️', title: t('trip_test_type'), hint: t('trip_test_type_hint') },
    {
      mode: 'survival',
      icon: '❤️',
      title: t('trip_test_survival'),
      hint: local.survival_best ? t('trip_test_best', { count: local.survival_best }) : t('trip_test_survival_hint'),
    },
  ];
  return (
    <View style={styles.column}>
      <Text style={tripStyles.sectionTitle} accessibilityRole="header">{t('trip_checks_title')}</Text>
      <Text style={tripStyles.small}>{t('trip_checks_hint')}</Text>
      {rows.map((row) => (
        <TouchableOpacity key={row.mode} style={[tripStyles.card, tripStyles.row]} onPress={() => start(row.mode)} accessibilityRole="button" testID={`trip.test.${row.mode}`}>
          <Text style={styles.icon}>{row.icon}</Text>
          <View style={tripStyles.flex}>
            <Text style={styles.title}>{row.title}</Text>
            <Text style={tripStyles.small}>{row.hint}</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>
      ))}
      {weak.length ? (
        <View style={tripStyles.card}>
          <Text style={styles.title}>{t('trip_test_weak')}</Text>
          {weak.map((g) => (
            <View key={g.slug} style={styles.weakRow}>
              <View style={tripStyles.row}>
                <Text style={[tripStyles.small, tripStyles.flex]}>{g.name}</Text>
                <Text style={tripStyles.small}>{g.known}/{g.total}</Text>
              </View>
              <Bar value={g.known} total={g.total} />
            </View>
          ))}
          <TouchableOpacity style={tripStyles.primaryButton} onPress={() => start('weak')} accessibilityRole="button" testID="trip.test.weak">
            <Text style={tripStyles.primaryButtonText}>{t('trip_test_weak_start')}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  column: { gap: 10 },
  locked: { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.primary[200], borderRadius: 16, padding: 12, gap: 6 },
  icon: { fontSize: 24 },
  title: { fontSize: 16, fontWeight: '700', color: colors.primary[800] },
  chevron: { fontSize: 24, color: colors.primary[500] },
  weakRow: { gap: 4 },
});
