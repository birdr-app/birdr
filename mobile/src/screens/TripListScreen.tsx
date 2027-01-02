import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { fetchTrips, tripLanguage, tripSections, type TripCountryLink, type TripSummary } from '../api/trip';
import { CountrySelect } from '../components/CountrySelect';
import { TripLoading, tripStyles } from '../components/TripParts';
import { TripRequestForm } from '../components/TripRequestForm';
import { UnderConstruction } from '../components/UnderConstruction';
import { useTranslation } from '../i18n/TranslationContext';
import { tripFlag } from '../lib/league';
import { colors } from '../theme';

type Nav = NativeStackNavigationProp<{ TripHome: { country: string } }>;

/** The countries with Trip prep. */
export function TripListScreen() {
  const navigation = useNavigation<Nav>();
  const { t, locale } = useTranslation();
  const lang = tripLanguage(locale);
  const [trips, setTrips] = useState<TripSummary[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    setError(false);
    fetchTrips(lang)
      .then(setTrips)
      .catch(() => setError(true));
  }, [lang]);
  useEffect(load, [load]);

  if (!trips) return <TripLoading error={error} onRetry={load} />;
  const countryLinks = (countries: TripCountryLink[]) => (
    <View style={styles.links}>
      {countries.map((c) => (
        <TouchableOpacity
          key={c.key}
          style={styles.link}
          onPress={() => navigation.navigate('TripHome', { country: c.trip.country })}
          accessibilityRole="link"
          accessibilityLabel={c.name}
          testID={`trip.list.${c.key.replace(':', '.')}`}
        >
          <Text style={styles.name}>
            {tripFlag(c.code)} {c.name}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  const sections = tripSections(trips, lang);
  // Every country you can prepare for, also those that are part of a larger trip.
  const available = sections.flatMap((s) => [...s.countries, ...s.groups.flatMap((g) => g.countries)]);

  return (
    <ScrollView
      style={tripStyles.container}
      contentContainerStyle={tripStyles.content}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Text style={tripStyles.body}>{t('trip_list_intro')}</Text>
      <CountrySelect
        value={null}
        countries={available.map((c) => ({ code: c.code, name: c.name }))}
        onChange={(picked) => {
          const match = available.find((c) => c.code === picked?.code);
          if (match) navigation.navigate('TripHome', { country: match.trip.country });
        }}
        testID="trip.list.country"
      />
      <UnderConstruction feature="Trip prep" lang={lang} />
      {sections.map((section) => (
        <View key={section.continent}>
          <Text style={styles.continent} accessibilityRole="header">
            {t(`trip_continent_${section.continent}`)}
          </Text>
          {section.countries.length ? countryLinks(section.countries) : null}
          {section.groups.map((group) => (
            // A trip over several countries is played as a whole: one button, its countries only named.
            <TouchableOpacity
              key={group.trip.country}
              style={styles.group}
              onPress={() => navigation.navigate('TripHome', { country: group.trip.country })}
              accessibilityRole="link"
              accessibilityLabel={`${group.trip.name}: ${group.countries.map((c) => c.name).join(', ')}`}
              testID={`trip.list.${group.trip.country}`}
            >
              <View style={styles.groupTitle}>
                <Text style={styles.name}>{group.trip.name}</Text>
                <Text style={styles.chevron}>›</Text>
              </View>
              <Text style={styles.member}>{group.countries.map((c) => c.name).join(', ')}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ))}
      <TripRequestForm />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  continent: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.primary[600],
    borderBottomWidth: 3,
    borderBottomColor: colors.primary[300],
    paddingBottom: 4,
    marginTop: 12,
    marginBottom: 4,
  },
  group: {
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.primary[200],
    borderRadius: 10,
    backgroundColor: '#fff',
  },
  groupTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  chevron: { fontSize: 22, color: colors.primary[500] },
  member: { fontSize: 14, color: colors.primary[700] },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 },
  link: { paddingVertical: 6 },
  name: { fontSize: 16, fontWeight: '600', color: colors.primary[800] },
});
