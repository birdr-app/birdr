import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { loadTripState, updateTripState, withTravelMonth, type TripUnit } from '../api/trip';
import { FoldedAbout, Kicker, TripBackLink, TripLoading, TripRing, UnitRow, tripStyles } from '../components/TripParts';
import { TripStory } from '../components/TripStory';
import { UnderConstruction } from '../components/UnderConstruction';
import { useRegionKnown, useTrip } from '../hooks/useTrip';
import { useTripMonth } from '../hooks/useTripMonth';
import { useTranslation } from '../i18n/TranslationContext';
import { orderedUnits, tripComplete, tripNextStep } from '../lib/tripQuiz';
import { rememberTrip, tripFlag } from '../lib/currentTrip';
import type { TestMode } from '../lib/tripTest';
import { TripChecks } from '../components/TripChecks';
import { TripCelebration } from '../components/TripCelebration';
import { colors } from '../theme';

export type TripRoutes = {
  TripHome: { country: string };
  TripFamilies: { country: string };
  TripUnit: { country: string; slug: string };
  TripTest: { country: string; mode: TestMode };
  TripEndemics: { country: string };
};

/** The trip's home: the main progress number and what to do next. */
export function TripHomeScreen() {
  const route = useRoute<RouteProp<TripRoutes, 'TripHome'>>();
  const navigation = useNavigation<NativeStackNavigationProp<TripRoutes>>();
  const country = route.params.country.toUpperCase();
  const { t, locale } = useTranslation();
  const { trip: baseTrip, error, reload, local, setLocal, known, knownGroups, progress } = useTrip(country);
  const travel = useTripMonth(country);
  // In a travel month the first day holds the birds that are likely then (not the migrants that have left).
  const trip = useMemo(() => (baseTrip ? withTravelMonth(baseTrip, travel.firstDay) : baseTrip), [baseTrip, travel.firstDay]);
  const regionKnown = useRegionKnown(trip?.regions ?? []);
  const monthNames = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleString(locale, { month: 'short' }));
  // On a region pack: whether the player added it to the country's trip (stored with the country).
  const [inParent, setInParent] = useState<boolean | null>(null);
  useEffect(() => {
    if (trip?.parent) loadTripState(trip.parent).then((s) => setInParent(s.regions.includes(country)));
  }, [trip?.parent, country]);

  useEffect(() => {
    if (trip) navigation.setOptions({ title: `${tripFlag(trip.parent || country)} ${trip.name}` });
  }, [trip, country, navigation]);

  // The trip you opened last is the one the home screen follows.
  const opened = trip ? trip.parent || country : null;
  useEffect(() => {
    if (opened) void rememberTrip(opened);
  }, [opened]);

  if (!trip) return <TripLoading error={error} onRetry={reload} />;

  const codes = Object.keys(trip.species);
  const knownCount = codes.filter((c) => known.has(c)).length;
  const endemicCodes = codes.filter((c) => trip.species[c].endemic);
  const endemicsKnown = endemicCodes.filter((c) => known.has(c)).length;
  const done = new Set(local.units_done);
  const familiesDone = local.families_done || trip.groups.every((g) => knownGroups.has(g.slug));
  const units = orderedUnits(trip, knownGroups);
  const unitImage = (unit: TripUnit) => trip.species[unit.species[0]]?.images[0]?.url;
  const knownIn = (unit: TripUnit) => unit.species.filter((c) => known.has(c)).length;
  // A region pack adds birds to the country's trip: no families, first day or endemics of its own.
  const isPack = !!trip.parent;
  const regions = trip.regions ?? [];
  // Regions the player added count in the main total and percentage.
  const added = regions.filter((r) => local.regions.includes(r.country));
  const totalSpecies = codes.length + added.reduce((n, r) => n + r.species_count, 0);
  const totalKnown = knownCount + added.reduce((n, r) => n + Math.min(regionKnown[r.country] ?? 0, r.species_count), 0);
  const toggle = (list: string[], code: string) => (list.includes(code) ? list.filter((r) => r !== code) : [...list, code]);
  const toggleRegion = (code: string) => {
    updateTripState(country, (s) => ({ ...s, regions: toggle(s.regions, code) })).then(setLocal);
  };
  const toggleInParent = () => {
    if (!trip.parent) return;
    updateTripState(trip.parent, (s) => ({ ...s, regions: toggle(s.regions, country) })).then((s) =>
      setInParent(s.regions.includes(country))
    );
  };
  // Plus: birds an Advanced game asks about that the trip doesn't teach yet.
  const plusOpen = (trip.plus?.units ?? []).filter((u) => !done.has(u.slug));
  const plusImage = (unit: TripUnit) => trip.plus?.species[unit.species[0]]?.images[0]?.url;
  const openUnit = (slug: string) => navigation.navigate('TripUnit', { country, slug });

  // What to do next: the first day, then the families, then the next unit.
  let next: { label: string; title: string; go: () => void } | null = null;
  const step = tripNextStep(trip, local, knownGroups);
  // After the country's own units: the regions the player added, in order.
  const region = added.find((r) => (regionKnown[r.country] ?? 0) < r.species_count);
  if (step?.kind === 'families') {
    next = { label: t('trip_next'), title: t('trip_families_title'), go: () => navigation.navigate('TripFamilies', { country }) };
  } else if (step) {
    next = {
      label: t(step.kind === 'first_day' ? 'trip_start_here' : 'trip_next'),
      title: step.unit.title,
      go: () => openUnit(step.unit.slug),
    };
  } else if (region) {
    next = { label: t('trip_next'), title: region.name, go: () => navigation.push('TripHome', { country: region.country }) };
  }

  return (
    <ScrollView style={tripStyles.container} contentContainerStyle={tripStyles.content}>
      {trip.parent ? <TripBackLink country={trip.parent} name={trip.parent_name ?? trip.parent} /> : null}
      <View style={styles.hero}>
        <TripRing value={totalSpecies ? totalKnown / totalSpecies : 0} />
        <View style={tripStyles.flex}>
          <Text style={styles.heroKicker}>{t('trip_get_ready', { country: isPack ? `${trip.parent_name}: ${trip.name}` : trip.name })}</Text>
          <Text style={styles.heroTitle}>{t('trip_known_count', { known: totalKnown, total: totalSpecies })}</Text>
          {added.length ? (
            <Text style={styles.heroLine}>{t('trip_with_regions', { regions: added.map((r) => r.name).join(', ') })}</Text>
          ) : null}
          <Text style={styles.heroLine}>
            {endemicCodes.length ? `${t('trip_endemics_count', { known: endemicsKnown, total: endemicCodes.length })} · ` : ''}
            {t('trip_units_count', { done: trip.units.filter((u) => done.has(u.slug)).length, total: trip.units.length })}
          </Text>
          {progress && progress.known.length > 0 && knownCount > 0 ? (
            <Text style={styles.heroHint}>{t('trip_known_hint')}</Text>
          ) : null}
        </View>
      </View>

      {next ? (
        <View style={[tripStyles.card, tripStyles.cardStrong]}>
          <Kicker>{next.label}</Kicker>
          <Text style={styles.nextTitle}>{next.title}</Text>
          <TouchableOpacity style={tripStyles.primaryButton} onPress={next.go} accessibilityRole="button" testID="trip.next">
            <Text style={tripStyles.primaryButtonText}>{t('trip_continue')}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
      {tripComplete(trip, local, knownGroups) ? (
        <TripCelebration country={trip.parent || country} name={trip.parent_name || trip.name} />
      ) : !next ? (
        <View style={[tripStyles.card, tripStyles.cardStrong]}>
          <Text style={styles.nextTitle}>{t('trip_all_done')}</Text>
        </View>
      ) : null}

      {isPack && inParent !== null ? (
        <View style={[tripStyles.card, styles.addRow]}>
          <Text style={[tripStyles.small, tripStyles.flex]}>
            {inParent
              ? t('trip_region_in_parent', { country: trip.parent_name ?? '' })
              : t('trip_region_add_hint', { country: trip.parent_name ?? '' })}
          </Text>
          <TouchableOpacity
            style={inParent ? styles.addButtonOutline : styles.addButton}
            onPress={toggleInParent}
            accessibilityRole="button"
            testID="trip.addToParent"
          >
            <Text style={inParent ? styles.addButtonOutlineText : styles.addButtonText}>
              {inParent ? t('trip_region_remove') : t('trip_region_add')}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <TripChecks country={country} trip={trip} local={local} known={known} />

      <FoldedAbout folded={!trip.parent && familiesDone}>
        {trip.intro ? <Text style={tripStyles.body}>{trip.intro}</Text> : null}
        <TripStory trip={trip} />
      </FoldedAbout>
      <UnderConstruction feature="Trip prep" />

      {!isPack ? <Text style={tripStyles.sectionTitle}>{t('trip_start_section')}</Text> : null}
      {!isPack ? <UnitRow
        title={trip.first_day.title}
        subtitle={`${knownIn(trip.first_day)}/${trip.first_day.species.length}`}
        image={unitImage(trip.first_day)}
        known={knownIn(trip.first_day)}
        total={trip.first_day.species.length}
        done={done.has(trip.first_day.slug)}
        onPress={() => openUnit(trip.first_day.slug)}
        testID="trip.firstDay"
      /> : null}
      {!isPack ? <UnitRow
        title={t('trip_families_title')}
        subtitle={t('trip_groups_count', { count: trip.groups.length })}
        image={trip.species[trip.groups[0]?.species[0]]?.images[0]?.url}
        known={trip.groups.filter((g) => knownGroups.has(g.slug)).length}
        total={trip.groups.length}
        done={familiesDone}
        onPress={() => navigation.navigate('TripFamilies', { country })}
        testID="trip.families"
      /> : null}
      {endemicCodes.length && trip.endemics.units.length ? (
        <UnitRow
          title={t('trip_endemics_title', { country: trip.name })}
          subtitle={`${endemicsKnown}/${endemicCodes.length}`}
          image={trip.species[endemicCodes[0]]?.images[0]?.url}
          known={endemicsKnown}
          total={endemicCodes.length}
          done={trip.endemics.units.length > 0 && trip.endemics.units.every((u) => done.has(u.slug))}
          onPress={() => navigation.navigate('TripEndemics', { country })}
          testID="trip.endemics"
        />
      ) : null}


      {travel.hasData ? (
        <View style={styles.monthBox}>
          <Text style={tripStyles.sectionTitle}>{t('trip_month_title')}</Text>
          <View style={styles.monthChips}>
            {[0, ...monthNames.map((_, i) => i + 1)].map((m) => (
              <TouchableOpacity
                key={m}
                onPress={() => travel.setMonth(m)}
                style={[styles.chip, travel.month === m && styles.chipOn]}
                testID={`trip.month.${m}`}
              >
                <Text style={[styles.chipText, travel.month === m && styles.chipTextOn]}>
                  {m === 0 ? t('trip_month_any') : monthNames[m - 1]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          {travel.month ? (
            <Text style={tripStyles.small}>
              {t('trip_month_summary', {
                count: codes.filter(travel.inSeason).length,
                total: codes.length,
                month: monthNames[travel.month - 1],
              })}
            </Text>
          ) : null}
        </View>
      ) : null}
      <Text style={tripStyles.sectionTitle}>{t('trip_units_section')}</Text>
      <Text style={tripStyles.small}>{t('trip_units_hint')}</Text>
      {units.map((unit) => (
        <UnitRow
          key={unit.slug}
          title={unit.title}
          subtitle={`${knownIn(unit)}/${unit.species.length}${travel.month ? ` · ${unit.species.filter(travel.inSeason).length} ${t('trip_month_likely')}` : ''}`}
          image={unitImage(unit)}
          known={knownIn(unit)}
          total={unit.species.length}
          done={done.has(unit.slug)}
          highlight={next?.title === unit.title}
          onPress={() => openUnit(unit.slug)}
          testID={`trip.unit.${unit.slug}`}
        />
      ))}
      {regions.length ? (
        <>
          <Text style={tripStyles.sectionTitle}>{t('trip_regions_section')}</Text>
          <Text style={tripStyles.small}>{t('trip_regions_hint', { country: trip.name })}</Text>
          {regions.map((region) => {
            const isAdded = local.regions.includes(region.country);
            return (
              <View key={region.country} style={styles.regionRow}>
                <View style={tripStyles.flex}>
                  <UnitRow
                    title={region.name}
                    image={region.image ?? undefined}
                    subtitle={t('trip_region_species', { count: region.species_count })}
                    known={regionKnown[region.country] ?? 0}
                    total={region.species_count}
                    done={(regionKnown[region.country] ?? 0) >= region.species_count}
                    onPress={() => navigation.push('TripHome', { country: region.country })}
                    testID={`trip.region.${region.country}`}
                  />
                </View>
                <TouchableOpacity
                  style={isAdded ? styles.addButton : styles.addButtonOutline}
                  onPress={() => toggleRegion(region.country)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isAdded }}
                  testID={`trip.regionAdd.${region.country}`}
                >
                  <Text style={isAdded ? styles.addButtonText : styles.addButtonOutlineText}>
                    {isAdded ? `✓ ${t('trip_region_added')}` : `+ ${t('trip_region_add')}`}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </>
      ) : null}
      {plusOpen.length ? (
        <>
          <Text style={tripStyles.sectionTitle}>{t('trip_plus_section')}</Text>
          <Text style={tripStyles.small}>{t('trip_plus_hint')}</Text>
          {plusOpen.slice(0, 3).map((unit) => (
            <UnitRow
              key={unit.slug}
              title={unit.title}
              subtitle={`${knownIn(unit)}/${unit.species.length}`}
              image={plusImage(unit)}
              known={knownIn(unit)}
              total={unit.species.length}
              done={false}
              highlight={next?.title === unit.title}
              onPress={() => openUnit(unit.slug)}
              testID={`trip.unit.${unit.slug}`}
            />
          ))}
          {plusOpen.length > 3 ? <Text style={tripStyles.small}>{t('trip_plus_more', { count: plusOpen.length - 3, birds: plusOpen.slice(3).reduce((n, u) => n + u.species.length, 0) })}</Text> : null}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  monthBox: { backgroundColor: '#fff', borderRadius: 16, padding: 12, borderWidth: 1, borderColor: colors.primary[200], gap: 8 },
  monthChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.primary[300] },
  chipOn: { backgroundColor: colors.primary[700], borderColor: colors.primary[700] },
  chipText: { color: colors.primary[800], fontSize: 13 },
  chipTextOn: { color: '#fff' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: colors.secondary[700], borderRadius: 16, padding: 16 },
  heroKicker: { color: colors.secondary[100], fontSize: 13, fontWeight: '700' },
  heroTitle: { color: '#fff', fontSize: 18, fontWeight: '700', marginTop: 2 },
  heroLine: { color: colors.secondary[100], fontSize: 14, marginTop: 2 },
  heroHint: { color: colors.secondary[100], fontSize: 12, marginTop: 4 },
  nextTitle: { fontSize: 20, fontWeight: '700', color: colors.primary[800] },
  regionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  addButton: { backgroundColor: colors.primary[500], borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12, minWidth: 84, alignItems: 'center' },
  addButtonText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  addButtonOutline: { borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10, minWidth: 84, alignItems: 'center', borderWidth: 2, borderColor: colors.primary[300] },
  addButtonOutlineText: { color: colors.primary[700], fontSize: 14, fontWeight: '700' },
});
