import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
  Switch,
} from 'react-native';
import { useNavigation, useFocusEffect, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { useProfile } from '../context/ProfileContext';
import { useTranslation } from '../i18n/TranslationContext';
import { useGame } from '../context/GameContext';
import {
  troubleSpotDisplayName,
  troubleSpotPairDisplayName,
} from '../utils/troubleSpotDisplayName';
import { SpeciesCoverThumb } from '../components/SpeciesCoverThumb';
import {
  fetchGlobalTroubleSpots,
  fetchTroubleSpots,
  startConfusionPairPractice,
  startCustomPickPractice,
  startMixupPractice,
  startSpeciesPractice,
  type TroubleSpotFlock,
  type TroubleSpotPair,
  type TroubleSpotSpecies,
} from '../api/practice';
import { loadCountries, type Country } from '../api/countries';
import { CountrySelect } from '../components/CountrySelect';
import * as playerApi from '../api/player';
import {
  customPicksForTab,
  readCustomPicks,
  removeCustomPick,
  type CustomPick,
} from '../lib/customPicks';
import { colors } from '../theme';

type TabKey = 'species' | 'pairs' | 'flocks';

function formatRate(rate: number | null): string {
  if (rate == null) return '—';
  return `${Math.round(rate)}%`;
}

type TroubleSpotsScope = 'me' | 'everyone';

export function TroubleSpotsScreen({ scope = 'me' }: { scope?: TroubleSpotsScope }) {
  const everyone = scope === 'everyone';
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>();
  const route = useRoute();
  const { t, locale } = useTranslation();
  const { isAuthenticated } = useAuth();
  const { profile, ready: profileReady } = useProfile();
  const { loadGame, setGame, setPlayer } = useGame();

  const speciesLanguage = useMemo(
    () => (profile?.language?.trim() || locale).toLowerCase(),
    [profile?.language, locale],
  );

  const [activeTab, setActiveTab] = useState<TabKey>('species');
  const [species, setSpecies] = useState<TroubleSpotSpecies[]>([]);
  const [pairs, setPairs] = useState<TroubleSpotPair[]>([]);
  const [flocks, setFlocks] = useState<TroubleSpotFlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [startingPairKey, setStartingPairKey] = useState<string | null>(null);
  const [startingSpeciesId, setStartingSpeciesId] = useState<number | null>(null);
  const [startingFlockKey, setStartingFlockKey] = useState<string | null>(null);
  const [customPicks, setCustomPicks] = useState<CustomPick[]>([]);
  const [startingCustomKey, setStartingCustomKey] = useState<string | null>(null);
  const [country, setCountry] = useState<Country | null>(null);
  const [countries, setCountries] = useState<Country[]>([]);
  const [includeFixed, setIncludeFixed] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || countries.length > 0) return;
    loadCountries()
      .then(setCountries)
      .catch(() => {});
  }, [isAuthenticated, countries.length]);

  const effectiveCountry = useMemo(() => {
    if (country) return country;
    const code = profile?.country_code?.trim()?.toUpperCase();
    if (!code) return null;
    return countries.find((c) => c.code === code) ?? { code, name: code };
  }, [country, profile?.country_code, countries]);

  const effectiveCountryCode = effectiveCountry?.code;

  const visibleSpecies = useMemo(
    () => (includeFixed ? species : species.filter((row) => !row.fixed)),
    [species, includeFixed],
  );
  const visiblePairs = useMemo(
    () => (includeFixed ? pairs : pairs.filter((pair) => !pair.fixed)),
    [pairs, includeFixed],
  );

  const load = useCallback(async (showRefresh = false) => {
    if (!isAuthenticated && !everyone) {
      setLoading(false);
      return;
    }
    if (!profileReady) {
      setLoading(false);
      return;
    }
    if (showRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const fetchRows = everyone ? fetchGlobalTroubleSpots : fetchTroubleSpots;
      const data = await fetchRows(effectiveCountryCode, speciesLanguage);
      setSpecies(data.species);
      setPairs(data.pairs);
      setFlocks(data.flocks ?? []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t('failed_load'));
      setSpecies([]);
      setPairs([]);
      setFlocks([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAuthenticated, everyone, profileReady, effectiveCountryCode, speciesLanguage, t]);

  useFocusEffect(
    useCallback(() => {
      const tab = (route.params as { tab?: string } | undefined)?.tab;
      if (tab === 'pairs' || tab === 'species' || tab === 'flocks') setActiveTab(tab);
      void load();
      void readCustomPicks().then(setCustomPicks);
    }, [load, route.params]),
  );

  // Practice games need an account; the everyone screen is open to visitors.
  const requireLogin = () => {
    if (isAuthenticated) return false;
    navigation.navigate('Login' as never);
    return true;
  };

  const handlePracticePair = async (pair: TroubleSpotPair) => {
    if (requireLogin()) return;
    const key = `${pair.low_id}-${pair.high_id}`;
    setStartingPairKey(key);
    setError(null);
    try {
      const result = await startConfusionPairPractice(pair.low_id, pair.high_id, effectiveCountryCode);
      const p = await playerApi.getPlayer(result.player_token);
      if (p) setPlayer(p);
      const game = await loadGame(result.game.token);
      if (game) {
        setGame(game);
        navigation.navigate('GamePlay' as never);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t('failed_load'));
    } finally {
      setStartingPairKey(null);
    }
  };

  const handlePracticeSpecies = async (speciesId: number) => {
    if (requireLogin()) return;
    setStartingSpeciesId(speciesId);
    setError(null);
    try {
      const result = await startSpeciesPractice(speciesId, effectiveCountryCode);
      const p = await playerApi.getPlayer(result.player_token);
      if (p) setPlayer(p);
      const game = await loadGame(result.game.token);
      if (game) {
        setGame(game);
        navigation.navigate('GamePlay' as never);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t('failed_load'));
    } finally {
      setStartingSpeciesId(null);
    }
  };

  const handlePracticeFlock = async (flock: TroubleSpotFlock) => {
    if (requireLogin()) return;
    const speciesIds = flock.species.map((member) => member.species_id);
    setStartingFlockKey(speciesIds.join('-'));
    setError(null);
    try {
      const result = await startMixupPractice(speciesIds, effectiveCountryCode);
      const p = await playerApi.getPlayer(result.player_token);
      if (p) setPlayer(p);
      const game = await loadGame(result.game.token);
      if (game) {
        setGame(game);
        navigation.navigate('GamePlay' as never);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t('failed_load'));
    } finally {
      setStartingFlockKey(null);
    }
  };

  const handlePracticeCustom = async (pick: CustomPick) => {
    if (requireLogin()) return;
    setStartingCustomKey(pick.key);
    setError(null);
    try {
      const result = await startCustomPickPractice(
        pick.species.map((member) => member.id),
        effectiveCountryCode,
      );
      const p = await playerApi.getPlayer(result.player_token);
      if (p) setPlayer(p);
      const game = await loadGame(result.game.token);
      if (game) {
        setGame(game);
        navigation.navigate('GamePlay' as never);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t('failed_load'));
    } finally {
      setStartingCustomKey(null);
    }
  };

  const openPair = (pair: TroubleSpotPair) => {
    navigation.navigate('TroubleSpotPair', {
      lowId: pair.low_id,
      highId: pair.high_id,
      lowName: troubleSpotPairDisplayName(pair.low_name, pair.low_name_nl, speciesLanguage),
      highName: troubleSpotPairDisplayName(pair.high_name, pair.high_name_nl, speciesLanguage),
      lowLatin: pair.low_name_latin,
      highLatin: pair.high_name_latin,
      lowNl: pair.low_name_nl,
      highNl: pair.high_name_nl,
      lowCode: pair.low_code,
      highCode: pair.high_code,
      lowIllustrationUrl: pair.low_illustration_url,
      highIllustrationUrl: pair.high_illustration_url,
      totalWrong: pair.total_wrong,
      fixed: pair.fixed,
      countryCode: effectiveCountryCode,
    });
  };

  const openSpecies = (row: TroubleSpotSpecies) => {
    const displayName = troubleSpotDisplayName(row, speciesLanguage);
    navigation.navigate('TroubleSpotSpecies', {
      speciesId: row.species_id,
      name: displayName,
      latin: row.name_latin,
      nameNl: row.name_nl,
      code: row.code,
      illustrationUrl: row.illustration_url,
      timesShown: row.times_shown,
      wronglyAnswered: row.wrongly_answered,
      correctRate: row.correct_rate,
      errorRate: row.error_rate,
      fixed: row.fixed,
      countryCode: effectiveCountryCode,
    });
  };

  const tabs: { key: TabKey; label: string; count: number }[] = [
    { key: 'species', label: t('trouble_spots_tab_single'), count: visibleSpecies.length },
    { key: 'pairs', label: t('trouble_spots_tab_pairs'), count: visiblePairs.length },
    { key: 'flocks', label: t('trouble_spots_tab_groups'), count: flocks.length },
  ];

  const countryPicker = effectiveCountryCode ? (
    <CountrySelect
      value={effectiveCountry}
      onChange={setCountry}
      countries={countries}
      title={t('trouble_spots_select_country')}
      renderTrigger={({ open, label }) => (
        <TouchableOpacity
          onPress={open}
          accessibilityRole="button"
          accessibilityLabel={t('trouble_spots_change_country')}
        >
          <Text style={styles.subtitle}>
            {label}{' '}
            <Text style={styles.subtitleChevron}>▾</Text>
          </Text>
        </TouchableOpacity>
      )}
    />
  ) : (
    <TouchableOpacity
      onPress={() => navigation.navigate('Settings' as never)}
      accessibilityRole="button"
    >
      <Text style={styles.subtitle}>{t('trouble_spots_set_country')}</Text>
    </TouchableOpacity>
  );

  const customSection =
    activeTab === 'species' ? null : (
      <View style={styles.customSection}>
        <TouchableOpacity
          style={styles.customCreateRow}
          onPress={() =>
            navigation.navigate('TroubleSpotCustom', { countryCode: effectiveCountryCode })
          }
          accessibilityRole="button"
          testID="troubleSpots.customCreate"
        >
          <View style={styles.rowText}>
            <Text style={styles.customCreateTitle}>{t('trouble_spots_custom_create')}</Text>
            <Text style={styles.customCreateHint}>{t('trouble_spots_custom_intro')}</Text>
          </View>
          <View style={styles.customCreateButton}>
            <Text style={styles.customCreateButtonText}>
              {t('trouble_spots_custom_create_button')}
            </Text>
          </View>
        </TouchableOpacity>
        {customPicksForTab(customPicks, activeTab).map((pick) => {
          const busy = startingCustomKey === pick.key;
          return (
            <TouchableOpacity
              key={pick.key}
              style={styles.speciesRow}
              onPress={() => void handlePracticeCustom(pick)}
              disabled={busy || startingCustomKey != null}
              accessible={false}
            >
              <View style={styles.rowText}>
                <View style={styles.customBadge}>
                  <Text style={styles.customBadgeText}>{t('trouble_spots_custom_badge')}</Text>
                </View>
                {pick.species.map((member) => (
                  <Text key={member.id} style={styles.rowTitle} numberOfLines={1}>
                    {member.name}
                  </Text>
                ))}
              </View>
              <View style={styles.customActions}>
                <TouchableOpacity
                  style={[styles.practiceButtonCompact, busy && styles.practiceButtonDisabled]}
                  onPress={() => void handlePracticeCustom(pick)}
                  disabled={busy || startingCustomKey != null}
                >
                  {busy ? (
                    <ActivityIndicator size="small" color={colors.primary[50]} />
                  ) : (
                    <Text style={styles.practiceButtonTextCompact}>
                      {t('trouble_spots_practice_species')}
                    </Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.removeButtonCompact}
                  onPress={() => void removeCustomPick(pick.key).then(setCustomPicks)}
                  disabled={busy}
                  accessibilityRole="button"
                >
                  <Text style={styles.removeButtonTextCompact}>{t('trouble_spots_custom_remove')}</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    );

  const listBody =
    loading && !refreshing ? (
      <View style={styles.listLoading}>
        <ActivityIndicator size="large" color={colors.primary[500]} />
      </View>
    ) : activeTab === 'species' ? (
      visibleSpecies.length === 0 ? (
        <Text style={styles.muted}>{t('trouble_spots_no_species')}</Text>
      ) : (
        visibleSpecies.map((row) => {
          const busy = startingSpeciesId === row.species_id;
          const displayName = row.name_translated ?? row.name;
          return (
            <View key={row.species_id} style={styles.speciesRow}>
              <TouchableOpacity
                style={styles.speciesRowMain}
                onPress={() => (everyone ? void handlePracticeSpecies(row.species_id) : openSpecies(row))}
                accessibilityRole="button"
              >
                <SpeciesCoverThumb
                  speciesId={row.species_id}
                  initialUrl={row.illustration_url}
                  size={48}
                  alt={displayName}
                />
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{displayName}</Text>
                  <Text style={styles.rowSub} numberOfLines={1}>{row.name_latin}</Text>
                  {row.fixed ? (
                    <View style={styles.fixedBadge}>
                      <Text style={styles.fixedBadgeText}>{t('trouble_spots_pair_fixed')}</Text>
                    </View>
                  ) : null}
                  <Text style={styles.rowStatCompact} numberOfLines={1}>
                    {t('trouble_spots_correct_rate').replace('{rate}', formatRate(row.correct_rate))}
                    {' · '}
                    {t('trouble_spots_wrong_rate')
                      .replace('{wrong}', String(row.wrongly_answered))
                      .replace('{shown}', String(row.times_shown))
                      .replace('{rate}', formatRate(row.error_rate))}
                  </Text>
                </View>
                {everyone ? null : <Text style={styles.rowChevron}>›</Text>}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.practiceButtonCompact, busy && styles.practiceButtonDisabled]}
                onPress={() => void handlePracticeSpecies(row.species_id)}
                disabled={busy || startingSpeciesId != null}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={colors.primary[50]} />
                ) : (
                  <Text style={styles.practiceButtonTextCompact}>
                    {t('trouble_spots_practice_species')}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          );
        })
      )
    ) : activeTab === 'flocks' ? (
      flocks.length === 0 ? (
        <Text style={styles.muted}>{t('trouble_spots_no_flocks')}</Text>
      ) : (
        flocks.map((flock) => {
          const flockKey = flock.species.map((member) => member.species_id).join('-');
          const busy = startingFlockKey === flockKey;
          return (
            <TouchableOpacity
              key={flockKey}
              style={styles.speciesRow}
              onPress={() => void handlePracticeFlock(flock)}
              disabled={busy || startingFlockKey != null}
              accessible={false}
            >
              <View style={styles.rowText}>
                {flock.species.map((member) => (
                  <Text key={member.species_id} style={styles.rowTitle} numberOfLines={1}>
                    {troubleSpotPairDisplayName(
                      member.name_translated || member.name,
                      member.name_nl,
                      speciesLanguage,
                    )}
                  </Text>
                ))}
                <Text style={styles.rowStatCompact} numberOfLines={1}>
                  {t('trouble_spots_flock_summary')
                    .replace('{count}', String(flock.total_wrong))
                    .replace('{species}', String(flock.species.length))}
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.practiceButtonCompact, busy && styles.practiceButtonDisabled]}
                onPress={() => void handlePracticeFlock(flock)}
                disabled={busy || startingFlockKey != null}
              >
                {busy ? (
                  <ActivityIndicator size="small" color={colors.primary[50]} />
                ) : (
                  <Text style={styles.practiceButtonTextCompact}>
                    {t('trouble_spots_practice_species')}
                  </Text>
                )}
              </TouchableOpacity>
            </TouchableOpacity>
          );
        })
      )
    ) : visiblePairs.length === 0 ? (
      <Text style={styles.muted}>{t('trouble_spots_no_pairs')}</Text>
    ) : (
      visiblePairs.map((pair) => {
        const key = `${pair.low_id}-${pair.high_id}`;
        const busy = startingPairKey === key;
        const lowName = troubleSpotPairDisplayName(pair.low_name, pair.low_name_nl, speciesLanguage);
        const highName = troubleSpotPairDisplayName(pair.high_name, pair.high_name_nl, speciesLanguage);
        return (
          <View key={key} style={styles.speciesRow}>
            <TouchableOpacity
              style={styles.pairRowMain}
              onPress={() => (everyone ? void handlePracticePair(pair) : openPair(pair))}
              accessibilityRole="button"
            >
              <View style={styles.rowText}>
                <Text style={styles.rowTitle} numberOfLines={1}>{lowName}</Text>
                <Text style={styles.rowTitle} numberOfLines={1}>{highName}</Text>
                {pair.fixed ? (
                  <View style={styles.fixedBadge}>
                    <Text style={styles.fixedBadgeText}>{t('trouble_spots_pair_fixed')}</Text>
                  </View>
                ) : null}
                <Text style={styles.rowStatCompact} numberOfLines={1}>
                  {t('trouble_spots_pair_wrong').replace('{count}', String(pair.total_wrong))}
                </Text>
              </View>
              {everyone ? null : <Text style={styles.rowChevron}>›</Text>}
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.practiceButtonCompact, busy && styles.practiceButtonDisabled]}
              onPress={() => void handlePracticePair(pair)}
              disabled={busy || startingPairKey != null}
            >
              {busy ? (
                <ActivityIndicator size="small" color={colors.primary[50]} />
              ) : (
                <Text style={styles.practiceButtonTextCompact}>
                  {t('trouble_spots_practice_species')}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        );
      })
    );

  if (!isAuthenticated && !everyone) {
    return (
      <View style={styles.centered}>
        <Text style={styles.muted}>{t('trouble_spots_login')}</Text>
        <TouchableOpacity style={styles.cta} onPress={() => navigation.navigate('Login' as never)}>
          <Text style={styles.ctaText}>{t('login')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.controlsPanel}>
        <View style={styles.countryPickerWrap}>{countryPicker}</View>
        {everyone ? null : (
          <View style={styles.fixedToggleRow}>
            <Text style={styles.fixedToggleLabel} numberOfLines={1}>
              {t('trouble_spots_include_fixed')}
            </Text>
            <Switch
              value={includeFixed}
              onValueChange={setIncludeFixed}
              trackColor={{ false: colors.primary[200], true: colors.primary[400] }}
              thumbColor={includeFixed ? colors.primary[600] : '#f4f3f4'}
            />
          </View>
        )}
      </View>

      <View style={styles.tabBar}>
        {tabs.map((tab) => (
          <TouchableOpacity
            key={tab.key}
            style={[styles.tab, activeTab === tab.key && styles.tabActive]}
            onPress={() => setActiveTab(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === tab.key }}
          >
            <Text
              style={[styles.tabText, activeTab === tab.key && styles.tabTextActive]}
              numberOfLines={1}
            >
              {tab.label} ({tab.count})
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />
        }
      >
        {everyone ? <Text style={styles.intro}>{t('trouble_spots_everyone_intro')}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {customSection}
        {listBody}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff' },
  container: { flex: 1 },
  content: { padding: 20, paddingBottom: 40 },
  controlsPanel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 8,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.primary[200],
  },
  countryPickerWrap: {
    flexShrink: 1,
    minWidth: 0,
    paddingRight: 8,
  },
  subtitle: { fontSize: 14, color: colors.primary[600] },
  subtitleChevron: { fontSize: 12, color: colors.primary[500] },
  listLoading: {
    paddingVertical: 48,
    alignItems: 'center',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#fff',
  },
  fixedToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 8,
  },
  fixedToggleLabel: {
    fontSize: 13,
    color: colors.primary[600],
    maxWidth: 140,
  },
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 8,
    backgroundColor: '#fff',
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: colors.primary[50],
    alignItems: 'center',
  },
  tabActive: { backgroundColor: colors.primary[600] },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary[700],
    textAlign: 'center',
  },
  tabTextActive: { color: colors.primary[50] },
  muted: {
    fontSize: 16,
    color: colors.primary[700],
    textAlign: 'center',
    lineHeight: 22,
    paddingTop: 8,
  },
  intro: {
    fontSize: 14,
    color: colors.primary[700],
    marginBottom: 12,
  },
  error: {
    fontSize: 14,
    color: '#b00020',
    marginBottom: 12,
  },
  cta: {
    marginTop: 16,
    backgroundColor: colors.primary[600],
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  ctaText: { color: colors.primary[50], fontSize: 16, fontWeight: '600' },
  speciesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primary[200],
    backgroundColor: colors.primary[50],
  },
  speciesRowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  pairRowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  fixedBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#dcfce7',
    borderColor: '#17693F',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 4,
  },
  fixedBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1C7A4C',
    letterSpacing: 0.5,
  },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 15, fontWeight: '600', color: colors.primary[800] },
  rowSub: { fontSize: 12, color: colors.primary[600], marginTop: 1 },
  rowStatCompact: { fontSize: 11, color: colors.primary[600], marginTop: 2 },
  customSection: { marginBottom: 12 },
  customCreateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    marginBottom: 8,
    borderRadius: 12,
    backgroundColor: colors.secondary[700],
  },
  customCreateTitle: { fontSize: 15, fontWeight: '700', color: '#fff' },
  customCreateHint: { fontSize: 12, color: colors.secondary[100], marginTop: 2 },
  customCreateButton: { backgroundColor: '#fff', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 6 },
  customCreateButtonText: { color: colors.secondary[700], fontSize: 13, fontWeight: '700' },
  rowChevron: { fontSize: 24, color: colors.primary[500] },
  customBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primary[50],
    borderColor: colors.primary[500],
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 4,
  },
  customBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.primary[700],
    letterSpacing: 0.5,
  },
  customActions: { gap: 6, alignItems: 'stretch' },
  removeButtonCompact: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.primary[400],
    minWidth: 72,
    alignItems: 'center',
  },
  removeButtonTextCompact: { color: colors.primary[700], fontSize: 13, fontWeight: '600' },
  practiceButtonDisabled: { opacity: 0.7 },
  practiceButtonCompact: {
    flexShrink: 0,
    backgroundColor: colors.primary[600],
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    minWidth: 72,
    alignItems: 'center',
  },
  practiceButtonTextCompact: { color: colors.primary[50], fontSize: 13, fontWeight: '600' },
});
