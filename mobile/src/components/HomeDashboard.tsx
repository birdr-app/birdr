import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { fetchTroubleSpots, type TroubleSpotsResponse } from '../api/practice';
import { withTravelMonth } from '../api/trip';
import { useRegionKnown, useTrip } from '../hooks/useTrip';
import { useTripMonth } from '../hooks/useTripMonth';
import { useTranslation } from '../i18n/TranslationContext';
import { orderedUnits, tripNextStep } from '../lib/tripQuiz';
import { colors } from '../theme';
import { AppIcon } from './AppIcon';
import type { AppIconName } from '../constants/iconPaths';
import { TripChecks, testsProgress } from './TripChecks';
import { TripRing } from './TripParts';
import { useCachedState } from '../lib/homeCache';

/** "At home" or the trip you are preparing. */
export function HomeSwitch({
  tab,
  homeLabel,
  tripLabel,
  onChange,
}: {
  tab: 'home' | 'trip';
  homeLabel: string;
  tripLabel: string;
  onChange: (tab: 'home' | 'trip') => void;
}) {
  return (
    <View style={styles.switch} accessibilityRole="tablist">
      {(['home', 'trip'] as const).map((key) => (
        <TouchableOpacity
          key={key}
          style={[styles.switchTab, tab === key && styles.switchTabOn]}
          onPress={() => onChange(key)}
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === key }}
          testID={`home.tab.${key}`}
        >
          <Text style={[styles.switchText, tab === key && styles.switchTextOn]} numberOfLines={1}>
            {key === 'home' ? homeLabel : tripLabel}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

/** A small square of the dashboard. */
export function DashTile({
  icon,
  title,
  hint,
  tone,
  art,
  wide,
  onPress,
  testID,
}: {
  icon: AppIconName;
  title: string;
  hint?: string;
  /** 'brown' is the main action, in the colours of the Start a new game button. */
  tone?: 'olive' | 'brown';
  /** A picture instead of the icon. */
  art?: React.ReactNode;
  /** The full width, with the picture on the left. */
  wide?: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <TouchableOpacity
      style={[styles.tile, wide && styles.tileWide, tone === 'olive' && styles.tileOlive, tone === 'brown' && styles.tileBrown]}
      onPress={onPress}
      accessibilityRole="button"
      testID={testID}
    >
      <View style={wide ? styles.tileArtWide : undefined}>{art ?? <AppIcon name={icon} size={48} />}</View>
      <View style={wide ? styles.flex : styles.tileTexts}>
        <Text style={[styles.tileTitle, wide && styles.tileTextWide, tone === 'brown' && styles.tileTitleBrown]} numberOfLines={2}>{title}</Text>
        {hint ? <Text style={[styles.tileHint, wide && styles.tileTextWide, tone === 'brown' && styles.tileHintBrown]} numberOfLines={3}>{hint}</Text> : null}
      </View>
    </TouchableOpacity>
  );
}

/** Tricky birds as a tile: how much there is to fix. Renders nothing when there is nothing. */
export function TrickyTile({ countryCode, language }: { countryCode?: string; language: string }) {
  const navigation = useNavigation<any>();
  const { t } = useTranslation();
  const [data, setData] = useCachedState<TroubleSpotsResponse | null>(`tricky:${countryCode}:${language}`, null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      fetchTroubleSpots(countryCode, language)
        .then((response) => !cancelled && setData(response))
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [countryCode, language])
  );

  const pairs = data?.pairs.filter((p) => !p.fixed).length ?? 0;
  const birds = data?.species.filter((s) => !s.fixed && s.wrongly_answered > 0).length ?? 0;
  if (!pairs && !birds) return null;
  return (
    <DashTile
      wide
      icon="tricky"
      title={t('trouble_spots')}
      hint={pairs ? t('home_pairs_to_fix', { count: pairs }) : t('home_birds_to_fix', { count: birds })}
      tone="olive"
      onPress={() => navigation.navigate('TroubleSpots', { tab: pairs ? 'pairs' : 'species' })}
      testID="home.trickyTile"
    />
  );
}

/** The trip tab: how ready you are, what to do next and the way there. */
export function TripDashboard({ country, onRemove }: { country: string; onRemove: () => void }) {
  const navigation = useNavigation<any>();
  const { t } = useTranslation();
  const { trip: base, error, reload, local, known, knownGroups } = useTrip(country);
  const travel = useTripMonth(country);
  const regionKnown = useRegionKnown(base?.regions ?? []);
  const trip = base ? withTravelMonth(base, travel.firstDay) : null;
  const open = () => navigation.navigate('TripHome', { country });

  if (!trip) {
    return error ? (
      <TouchableOpacity style={styles.card} onPress={reload} accessibilityRole="button">
        <Text style={styles.link}>{t('trip_retry')}</Text>
      </TouchableOpacity>
    ) : null;
  }

  const codes = Object.keys(trip.species);
  const added = (trip.regions ?? []).filter((r) => local.regions.includes(r.country));
  const total = codes.length + added.reduce((n, r) => n + r.species_count, 0);
  const knownTotal =
    codes.filter((c) => known.has(c)).length +
    added.reduce((n, r) => n + Math.min(regionKnown[r.country] ?? 0, r.species_count), 0);
  const step = tripNextStep(trip, local, knownGroups);
  const units = orderedUnits(trip, knownGroups);
  const unitsDone = units.filter((u) => local.units_done.includes(u.slug)).length;
  const firstDone = local.units_done.includes(trip.first_day.slug);
  const familiesDone = local.families_done || trip.groups.every((g) => knownGroups.has(g.slug));
  const path = [
    { title: trip.first_day.title, done: firstDone, now: step?.kind === 'first_day' },
    { title: t('trip_families_title'), done: familiesDone, now: step?.kind === 'families' },
    {
      title: t('trip_units_section'),
      hint: t('home_trip_units', { done: unitsDone, total: units.length }),
      done: unitsDone === units.length,
      now: step?.kind === 'unit',
    },
    ...(added.length
      ? [{ title: t('trip_regions_section'), hint: added.map((r) => r.name).join(', '), done: knownTotal >= total, now: false }]
      : []),
    {
      title: t('trip_checks_title'),
      hint: testsProgress(trip, known).open ? t('home_trip_tests_open') : t('home_trip_tests_at'),
      done: false,
      now: !step && testsProgress(trip, known).open,
    },
  ];
  // Knowing half of the birds already, from any game, counts as on your way.
  const notStarted =
    !local.cards_seen.length && !local.units_done.length && !local.families_done && knownTotal * 2 < total;
  const goNext = () => {
    if (step?.kind === 'families') navigation.navigate('TripFamilies', { country });
    else if (step) navigation.navigate('TripUnit', { country, slug: step.unit.slug });
    else open();
  };

  return (
    <View style={styles.column}>
      <TouchableOpacity style={styles.hero} onPress={open} accessibilityRole="button" testID="home.trip.progress">
        <TripRing value={total ? knownTotal / total : 0} size={84} />
        <View style={styles.flex}>
          <Text style={styles.heroTitle}>{t('trip_known_count', { known: knownTotal, total })}</Text>
        </View>
      </TouchableOpacity>

      <View style={styles.card}>
        <Text style={styles.kicker}>{t(notStarted ? 'trip_title' : step?.kind === 'first_day' ? 'trip_start_here' : 'trip_next')}</Text>
        <Text style={styles.cardTitle}>
          {step?.kind === 'families' ? t('trip_families_title') : step ? step.unit.title : t('trip_all_done')}
        </Text>
        <TouchableOpacity style={styles.button} onPress={goNext} accessibilityRole="button" testID="home.trip.next">
          <Text style={styles.buttonText}>
            {notStarted ? t('home_start_trip', { country: trip.name }) : t('trip_continue')}
          </Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.section} accessibilityRole="header">{t('home_trip_path')}</Text>
      <View style={styles.card}>
        {path.map((row, i) => (
          <View key={row.title} style={[styles.pathRow, i > 0 && styles.pathLine]}>
            <View style={[styles.dot, row.done && styles.dotDone, row.now && styles.dotNow]}>
              <Text style={[styles.dotText, row.done && styles.dotTextDone]}>{row.done ? '✓' : i + 1}</Text>
            </View>
            <View style={styles.flex}>
              <Text style={styles.pathTitle}>{row.title}</Text>
              {'hint' in row && row.hint ? <Text style={styles.pathHint}>{row.hint}</Text> : null}
            </View>
          </View>
        ))}
      </View>

      <TripChecks country={country} trip={trip} local={local} known={known} />

      <TouchableOpacity style={styles.linkRow} onPress={open} accessibilityRole="button" testID="home.trip.open">
        <Text style={styles.link}>{t('home_trip_open')}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.linkRow} onPress={onRemove} accessibilityRole="button" testID="home.trip.remove">
        <Text style={styles.quietLink}>{t('home_trip_remove')}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  column: { gap: 10, marginBottom: 12 },
  switch: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    marginBottom: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.secondary[200],
  },
  switchTab: { flex: 1, alignItems: 'center', paddingVertical: 11, paddingHorizontal: 8, borderRadius: 999 },
  switchTabOn: { backgroundColor: colors.secondary[700] },
  switchText: { fontSize: 15, fontWeight: '700', color: colors.primary[800] },
  switchTextOn: { color: '#fff' },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: colors.secondary[700],
    borderRadius: 16,
    padding: 16,
    marginBottom: 2,
  },
  heroTitle: { color: '#fff', fontSize: 20, fontWeight: '800', marginTop: 2 },
  tile: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 2,
    padding: 12,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.secondary[200],
    backgroundColor: '#fff',
  },
  tileOlive: { backgroundColor: '#F1F5DC', borderColor: '#B9CC5E' },
  tileBrown: { backgroundColor: colors.primary[500], borderColor: colors.primary[400] },
  tileTitleBrown: { color: colors.primary[50], fontSize: 18 },
  tileHintBrown: { color: colors.primary[100], fontWeight: '600' },
  tileWide: { flex: 0, width: '100%', flexDirection: 'row', gap: 14, paddingVertical: 14 },
  tileArtWide: { width: 72, alignItems: 'center' },
  tileTexts: { alignItems: 'center', gap: 2 },
  tileTextWide: { textAlign: 'left' },
  tileTitle: { fontSize: 16, fontWeight: '700', color: colors.primary[800], textAlign: 'center' },
  tileHint: { fontSize: 13, color: colors.primary[800], textAlign: 'center' },
  card: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.secondary[200], padding: 14, gap: 8 },
  kicker: { fontSize: 13, fontWeight: '700', color: colors.primary[700], textTransform: 'uppercase' },
  cardTitle: { fontSize: 20, fontWeight: '700', color: colors.primary[800] },
  button: { backgroundColor: colors.primary[500], borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  section: { fontSize: 20, fontWeight: '800', color: colors.primary[800], marginTop: 6 },
  pathRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  pathLine: { borderTopWidth: 1, borderTopColor: colors.secondary[100] },
  pathTitle: { fontSize: 16, fontWeight: '700', color: colors.primary[800] },
  pathHint: { fontSize: 13, color: colors.primary[700] },
  dot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 3,
    borderColor: colors.secondary[200],
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotNow: { borderColor: colors.primary[500] },
  dotDone: { backgroundColor: colors.secondary[500], borderColor: colors.secondary[500] },
  dotText: { fontSize: 13, fontWeight: '800', color: colors.primary[800] },
  dotTextDone: { color: '#fff' },
  linkRow: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 12 },
  link: { fontSize: 16, fontWeight: '700', color: colors.primary[600] },
  quietLink: { fontSize: 14, color: colors.primary[700], textDecorationLine: 'underline' },
});
