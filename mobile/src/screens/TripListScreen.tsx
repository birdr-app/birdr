import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { fetchTrips, tripLanguage, tripSections, type TripCountryLink, type TripSummary } from '../api/trip';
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

  return (
    <ScrollView
      style={tripStyles.container}
      contentContainerStyle={tripStyles.content}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Text style={tripStyles.body}>{t('trip_list_intro')}</Text>
      <UnderConstruction feature="Trip prep" lang={lang} />
      {tripSections(trips, lang).map((section) => (
        <View key={section.continent}>
          <Text style={styles.continent} accessibilityRole="header">
            {t(`trip_continent_${section.continent}`)}
          </Text>
          {section.countries.length ? countryLinks(section.countries) : null}
          {section.groups.map((group) => (
            <View key={group.trip.country} style={styles.group}>
              <Text style={styles.region}>{group.trip.name}</Text>
              {countryLinks(group.countries)}
            </View>
          ))}
        </View>
      ))}
      <TripRequestForm />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  continent: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.primary[800],
    borderBottomWidth: 1,
    borderBottomColor: colors.primary[200],
    paddingBottom: 2,
  },
  group: { marginTop: 6 },
  region: { fontSize: 12, color: colors.primary[600] },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 },
  link: { paddingVertical: 6 },
  name: { fontSize: 16, fontWeight: '600', color: colors.primary[800] },
});
