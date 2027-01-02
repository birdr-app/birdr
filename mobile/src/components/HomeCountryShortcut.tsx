import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { updateProfile } from '../api/profile';
import { loadCountries, type Country } from '../api/countries';
import { useAuth } from '../context/AuthContext';
import { useGame } from '../context/GameContext';
import { useProfile } from '../context/ProfileContext';
import { useTranslation } from '../i18n/TranslationContext';
import { getCountryDisplayName } from '../i18n/countryNames';
import { filterPickerCountries, isCountryListEntry, placeParent, placeRegions, shortRegionName } from '../lib/countryGroups';
import { tripFlag } from '../lib/currentTrip';
import { colors } from '../theme';
import { AccessibleSheetModal } from './AccessibleSheetModal';

/** Saves a new home country: on your profile when signed in, and as the game country. */
export function useSaveHomeCountry() {
  const { refreshProfile } = useProfile();
  const { setCountry } = useGame();
  const { isAuthenticated } = useAuth();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = async (country: Country) => {
    setSaving(true);
    setFailed(false);
    try {
      // A guest has no profile; the game country is all there is.
      if (isAuthenticated) await updateProfile({ country_code: country.code });
      // Games and Survival start in the same country.
      setCountry(country);
      if (isAuthenticated) await refreshProfile();
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  };
  return { save, saving, failed };
}

type Row = { key: string; label: string; place: Country | null; selected?: boolean; back?: boolean };

/**
 * "▾ flag" next to a heading: picks a country and, where it has them, a state or province, in
 * one sheet. Without `onPick` the choice becomes your home country.
 */
export function HomeCountryShortcut({
  countryCode,
  onPick,
}: {
  /** The country or region now shown. */
  countryCode: string;
  /** Switch something else than your home country. */
  onPick?: (place: Country) => void;
}) {
  const { t, locale } = useTranslation();
  const { save, saving, failed } = useSaveHomeCountry();
  const [countries, setCountries] = useState<Country[]>([]);
  const [visible, setVisible] = useState(false);
  /** The country whose regions are listed; null lists the countries. */
  const [parent, setParent] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    loadCountries().then(setCountries).catch(() => {});
  }, []);

  const current = placeParent(countryCode, countries);
  const name = (place: Country) => shortRegionName(getCountryDisplayName(place, locale));
  const byName = (a: Row, b: Row) => a.label.localeCompare(b.label, locale, { sensitivity: 'base' });
  const query = search.trim().toLowerCase();
  const matches = (row: Row) => !query || row.label.toLowerCase().includes(query);

  const open = () => {
    setSearch('');
    setParent(placeRegions(current, countries).length ? current : null);
    setVisible(true);
  };
  const close = () => setVisible(false);
  const pick = (place: Country) => {
    close();
    if (onPick) onPick(place);
    else void save(place);
  };

  let rows: Row[] = [];
  if (parent) {
    const country = countries.find((c) => c.code === parent);
    const regions = placeRegions(parent, countries).map((region) => ({
      key: region.code,
      label: name(region),
      place: region,
      selected: region.code === countryCode,
    }));
    rows = [
      { key: '_back', label: `‹ ${t('all_countries')}`, place: null, back: true },
      ...(country && !query
        ? [{ key: '_whole', label: t('country_challenge_whole_country'), place: country, selected: parent === countryCode }]
        : []),
      ...regions.filter(matches),
    ];
  } else {
    const listed = filterPickerCountries(countries, true);
    const own = listed.filter(isCountryListEntry).map((country) => ({
      key: country.code,
      label: getCountryDisplayName(country, locale),
      place: country,
      selected: country.code === current,
    }));
    // A search also finds a state or province directly.
    const regions = query
      ? listed
          .filter((c) => c.parent && !isCountryListEntry(c))
          .map((region) => ({ key: region.code, label: name(region), place: region }))
      : [];
    rows = [
      ...own.filter((row) => row.place.code.toLowerCase() === 'world').filter(matches),
      ...[...own.filter((row) => row.place.code.toLowerCase() !== 'world'), ...regions].filter(matches).sort(byName),
    ];
  }

  const press = (row: Row) => {
    if (row.back) {
      setSearch('');
      setParent(null);
    } else if (row.place) {
      // A country with regions asks which one; the region step and a region itself are final.
      if (!parent && placeRegions(row.place.code, countries).length) {
        setSearch('');
        setParent(row.place.code);
      } else pick(row.place);
    }
  };

  const title = parent ? countries.find((c) => c.code === parent) : undefined;

  return (
    <View style={styles.wrap}>
      <TouchableOpacity
        style={styles.link}
        onPress={open}
        disabled={saving || !countries.length}
        accessibilityRole="button"
        accessibilityLabel={t('home_change_country')}
        testID="home.changeCountry"
      >
        {saving ? <ActivityIndicator size="small" color={colors.primary[500]} /> : <Text style={styles.text}>▾ {tripFlag(current)}</Text>}
      </TouchableOpacity>
      {failed ? <Text style={styles.error}>{t('failed_load')}</Text> : null}
      <AccessibleSheetModal visible={visible} onClose={close}>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            {title ? getCountryDisplayName(title, locale) : t('select_country')}
          </Text>
          <TouchableOpacity onPress={close} accessibilityRole="button" accessibilityLabel={t('close')}>
            <Text style={styles.close}>{t('close')}</Text>
          </TouchableOpacity>
        </View>
        <TextInput
          style={styles.search}
          placeholder={t('search')}
          placeholderTextColor={colors.primary[400]}
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
          accessibilityLabel={t('search')}
        />
        <FlatList
          // A new list per step, so each starts at the top.
          key={parent ?? 'countries'}
          style={styles.list}
          data={rows}
          keyExtractor={(row) => row.key}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.row, item.selected && styles.rowSelected]}
              onPress={() => press(item)}
              accessibilityRole="button"
              accessibilityState={{ selected: !!item.selected }}
            >
              <Text style={[styles.rowText, (item.selected || item.back) && styles.rowTextStrong]}>{item.label}</Text>
            </TouchableOpacity>
          )}
        />
      </AccessibleSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'flex-end' },
  link: { paddingVertical: 4, paddingLeft: 12, paddingRight: 4 },
  text: { fontSize: 20, color: colors.primary[700] },
  error: { fontSize: 13, color: colors.error[500], maxWidth: 160, textAlign: 'right' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12 },
  title: { flex: 1, fontSize: 18, fontWeight: '700', color: colors.primary[800] },
  close: { fontSize: 16, color: colors.primary[500], fontWeight: '600' },
  search: {
    borderWidth: 1,
    borderColor: colors.primary[200],
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
    fontSize: 16,
    color: colors.primary[800],
  },
  list: { flex: 1 },
  row: { paddingVertical: 14, paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.primary[100] },
  rowSelected: { backgroundColor: colors.primary[50] },
  rowText: { fontSize: 16, color: colors.primary[800] },
  rowTextStrong: { fontWeight: '700', color: colors.primary[700] },
});
