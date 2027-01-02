import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { loadCountries, type Country } from '../api/countries';
import { fetchTrips, tripLanguage, type TripSummary } from '../api/trip';
import { useGame } from '../context/GameContext';
import { getCountryDisplayName } from '../i18n/countryNames';
import { useTranslation } from '../i18n/TranslationContext';
import { shortRegionName } from '../lib/countryGroups';
import { tripFor } from '../lib/tripFor';
import { colors } from '../theme';
import { ChallengeCard } from './ChallengeCard';
import { HomeCountryShortcut } from './HomeCountryShortcut';
import { TripDashboard } from './HomeDashboard';
import { useCachedState } from '../lib/homeCache';

/**
 * The trip tab under the name of where you are going. Switching goes to the trip prep of that
 * country, or to its Country challenge when there is none.
 */
export function TripSection({
  country,
  onSwitch,
  onRemove,
}: {
  country: string;
  onSwitch: (country: string) => void;
  onRemove: () => void;
}) {
  const { t, locale } = useTranslation();
  const { country: gameCountry } = useGame();
  const [trips, setTrips] = useCachedState<TripSummary[] | null>(`trips:${locale}`, null);
  const [countries, setCountries] = useState<Country[]>([]);
  useEffect(() => {
    fetchTrips(tripLanguage(locale)).then(setTrips).catch(() => setTrips(trips ?? []));
    loadCountries().then(setCountries).catch(() => {});
  }, [locale]);

  const trip = trips ? tripFor(trips, country) : null;
  const countryName = (code: string) =>
    shortRegionName(getCountryDisplayName(countries.find((c) => c.code === code) ?? gameCountry, locale));
  const name = trip?.name ?? countryName(country);
  // Without the list of trips (offline) the dashboard shows its own retry.
  const prep = !trips || !trips.length || !!trip;

  return (
    <View>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">{trips ? name : ''}</Text>
        <HomeCountryShortcut
          countryCode={country}
          onPick={(picked) => onSwitch(tripFor(trips ?? [], picked.code)?.country ?? picked.code)}
        />
      </View>
      {!trips ? (
        <ActivityIndicator color={colors.primary[500]} />
      ) : prep ? (
        <TripDashboard key={country} country={country} onRemove={onRemove} />
      ) : (
        <>
          <ChallengeCard countryCode={country} countryName={countryName(country)} />
          <TouchableOpacity style={styles.remove} onPress={onRemove} accessibilityRole="button" testID="home.trip.remove">
            <Text style={styles.removeText}>{t('home_trip_remove')}</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', marginTop: 8, marginBottom: 10 },
  title: { flex: 1, fontSize: 20, fontWeight: '800', color: colors.primary[800] },
  remove: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 12 },
  removeText: { fontSize: 14, color: colors.primary[700], textDecorationLine: 'underline' },
});
