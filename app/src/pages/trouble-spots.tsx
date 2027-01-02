import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Flex,
  Heading,
  Spinner,
  Switch,
  Text,
  VStack,
} from '@chakra-ui/react';
import { FormattedMessage, useIntl } from 'react-intl';
import { useNavigate, useSearchParams } from 'react-router-dom';
import AppContext, { type Species } from '../core/app-context';
import { Page } from '../shared/components/layout';
import { SpeciesCoverThumb } from '../components/species-cover-thumb';
import { SpeciesName } from '../components/species-name';
import CountryCombobox from '../components/country-combobox';
import { useAuthProfile } from '../core/auth-profile-context';
import { UseCountries } from '../user/use-countries';
import {
  fetchGlobalTroubleSpots,
  fetchTroubleSpots,
  practiceApiErrorMessage,
  startConfusionPairPractice,
  startCustomPickPractice,
  startMixupPractice,
  startSpeciesPractice,
  type TroubleSpotFlock,
  type TroubleSpotPair,
  type TroubleSpotSpecies,
} from '../api/practice';
import { readCustomPicks, removeCustomPick, type CustomPick } from '../user/custom-picks';

const SPECIES_THUMB = '48px';

function troubleSpotSpecies(
  row: TroubleSpotSpecies,
  allSpecies: Species[] | undefined,
): Species {
  const fromList = allSpecies?.find((s) => s.id === row.species_id);
  const nameTranslated =
    fromList?.name_translated || row.name_translated || row.name;
  return {
    id: row.species_id,
    code: fromList?.code || '',
    name: row.name,
    name_latin: row.name_latin,
    name_nl: fromList?.name_nl || row.name_nl || '',
    name_translated: nameTranslated,
    tax_order: fromList?.tax_order || '',
    tax_family: fromList?.tax_family || '',
    tax_family_en: fromList?.tax_family_en || '',
    images: fromList?.images || [],
    videos: fromList?.videos || [],
    sounds: fromList?.sounds || [],
    illustration_url: row.illustration_url ?? fromList?.illustration_url ?? undefined,
  };
}

function pairDisplayName(
  name: string,
  nameNl: string | undefined,
  speciesId: number,
  allSpecies: Species[] | undefined,
  speciesLanguage: string,
): string {
  const fromList = allSpecies?.find((s) => s.id === speciesId);
  if (fromList?.name_translated) return fromList.name_translated;
  if (name.trim()) return name;
  if (speciesLanguage.startsWith('nl') && nameNl?.trim()) return nameNl.trim();
  return name;
}

type TabKey = 'species' | 'pairs' | 'flocks';

function formatRate(rate: number | null): string {
  if (rate == null) return '—';
  return `${Math.round(rate)}%`;
}

function tabFromSearch(value: string | null): TabKey {
  return value === 'pairs' || value === 'flocks' ? value : 'species';
}

type TroubleSpotsScope = 'me' | 'everyone';

export default function TroubleSpotsPage({ scope = 'me' }: { scope?: TroubleSpotsScope }) {
  const everyone = scope === 'everyone';
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const intl = useIntl();
  const { loadGame, loadPlayer, setGame, speciesLanguage, species: allSpecies } =
    useContext(AppContext);
  const { isAuthenticated: authenticated, profile } = useAuthProfile();
  const [activeTab, setActiveTab] = useState<TabKey>(() => tabFromSearch(searchParams.get('tab')));
  const [species, setSpecies] = useState<TroubleSpotSpecies[]>([]);
  const [pairs, setPairs] = useState<TroubleSpotPair[]>([]);
  const [flocks, setFlocks] = useState<TroubleSpotFlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [startingPairKey, setStartingPairKey] = useState<string | null>(null);
  const [startingSpeciesId, setStartingSpeciesId] = useState<number | null>(null);
  const [startingFlockKey, setStartingFlockKey] = useState<string | null>(null);
  const [customPicks, setCustomPicks] = useState<CustomPick[]>(() => readCustomPicks());
  const [startingCustomKey, setStartingCustomKey] = useState<string | null>(null);
  const [countryCode, setCountryCode] = useState<string | undefined>();
  const [includeFixed, setIncludeFixed] = useState(false);
  const { countries } = UseCountries();

  const countriesList = Array.isArray(countries) ? countries : [];
  // '' = all countries (only selectable on the everyone page).
  const effectiveCountryCode =
    (countryCode ?? profile?.country_code?.trim()?.toUpperCase()) || undefined;

  const visibleSpecies = useMemo(
    () => (includeFixed ? species : species.filter((row) => !row.fixed)),
    [species, includeFixed],
  );
  const visiblePairs = useMemo(
    () => (includeFixed ? pairs : pairs.filter((pair) => !pair.fixed)),
    [pairs, includeFixed],
  );

  const load = useCallback(async () => {
    if (!authenticated && !everyone) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const fetchRows = everyone ? fetchGlobalTroubleSpots : fetchTroubleSpots;
      const data = await fetchRows(effectiveCountryCode, speciesLanguage);
      setSpecies(data.species);
      setPairs(data.pairs);
      setFlocks(data.flocks ?? []);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load');
      setSpecies([]);
      setPairs([]);
      setFlocks([]);
    } finally {
      setLoading(false);
    }
  }, [authenticated, everyone, effectiveCountryCode, speciesLanguage]);

  useEffect(() => {
    void load();
  }, [load]);

  // Practice games need an account; the everyone page is open to visitors.
  const requireLogin = () => {
    if (authenticated) return false;
    navigate('/login');
    return true;
  };

  const handlePracticePair = async (pair: TroubleSpotPair) => {
    if (requireLogin()) return;
    const key = `${pair.low_id}-${pair.high_id}`;
    setStartingPairKey(key);
    setError(null);
    try {
      const result = await startConfusionPairPractice(pair.low_id, pair.high_id, effectiveCountryCode);
      localStorage.setItem('player-token', result.player_token);
      localStorage.setItem('game-token', result.game.token);
      await loadPlayer(result.player_token);
      const game = await loadGame(result.game.token);
      if (game) {
        setGame(game);
        navigate('/game/play');
      }
    } catch (e: unknown) {
      setError(practiceApiErrorMessage(e));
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
      localStorage.setItem('player-token', result.player_token);
      localStorage.setItem('game-token', result.game.token);
      await loadPlayer(result.player_token);
      const game = await loadGame(result.game.token);
      if (game) {
        setGame(game);
        navigate('/game/play');
      }
    } catch (e: unknown) {
      setError(practiceApiErrorMessage(e));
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
      localStorage.setItem('player-token', result.player_token);
      localStorage.setItem('game-token', result.game.token);
      await loadPlayer(result.player_token);
      const game = await loadGame(result.game.token);
      if (game) {
        setGame(game);
        navigate('/game/play');
      }
    } catch (e: unknown) {
      setError(practiceApiErrorMessage(e));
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
      localStorage.setItem('player-token', result.player_token);
      localStorage.setItem('game-token', result.game.token);
      await loadPlayer(result.player_token);
      const game = await loadGame(result.game.token);
      if (game) {
        setGame(game);
        navigate('/game/play');
      }
    } catch (e: unknown) {
      setError(practiceApiErrorMessage(e));
    } finally {
      setStartingCustomKey(null);
    }
  };

  useEffect(() => {
    setActiveTab(tabFromSearch(searchParams.get('tab')));
  }, [searchParams]);

  const selectTab = (key: TabKey) => {
    setActiveTab(key);
    const next = new URLSearchParams(searchParams);
    if (key === 'species') next.delete('tab');
    else next.set('tab', key);
    setSearchParams(next, { replace: true });
  };

  const speciesTabLabel = intl.formatMessage({
    id: 'trouble_spots_tab_single',
    defaultMessage: 'Single',
  });
  const pairsTabLabel = intl.formatMessage({
    id: 'trouble_spots_tab_pairs',
    defaultMessage: 'Pairs',
  });

  const flocksTabLabel = intl.formatMessage({
    id: 'trouble_spots_tab_groups',
    defaultMessage: 'Groups',
  });
  const countryQuery = effectiveCountryCode
    ? `?country=${encodeURIComponent(effectiveCountryCode)}`
    : '';
  const speciesNameById = (speciesId: number, fallback: string, nameNl?: string) =>
    pairDisplayName(fallback, nameNl, speciesId, allSpecies, speciesLanguage || 'en');

  const customPicksForTab = customPicks.filter((pick) =>
    activeTab === 'pairs' ? pick.species.length === 2 : pick.species.length > 2,
  );

  const pageTitle = (
    <Heading color="gray.800" size="lg" m={0}>
      {everyone ? (
        <FormattedMessage id="trouble_spots_everyone" defaultMessage="Everyone's tricky birds" />
      ) : (
        <FormattedMessage id="trouble_spots" defaultMessage="My tricky birds" />
      )}
    </Heading>
  );

  if (!authenticated && !everyone) {
    return (
      <Page>
        <Page.Header>{pageTitle}</Page.Header>
        <Page.Body>
          <VStack gap={4} align="stretch">
            <Text color="primary.700">
              <FormattedMessage
                id="trouble_spots_login"
                defaultMessage="Log in to see species you often miss and pairs you confuse."
              />
            </Text>
            <Button alignSelf="flex-start" colorPalette="primary" onClick={() => navigate('/login')}>
              <FormattedMessage id="login" defaultMessage="Login" />
            </Button>
          </VStack>
        </Page.Body>
      </Page>
    );
  }

  if (loading) {
    return (
      <Page>
        <Page.Header>{pageTitle}</Page.Header>
        <Page.Body>
          <Flex justify="center" py={12}>
            <Spinner size="lg" colorPalette="primary" />
          </Flex>
        </Page.Body>
      </Page>
    );
  }

  return (
    <Page>
      <Page.Header>{pageTitle}</Page.Header>
      <Page.Body>
        <VStack gap={6} align="stretch">
          {everyone ? (
            <Text color="primary.700">
              <FormattedMessage
                id="trouble_spots_everyone_intro"
                defaultMessage="The birds all Motmot players get wrong most often."
              />
            </Text>
          ) : null}
          {everyone && countriesList.length > 0 ? (
            <Box>
              <Text fontSize="sm" fontWeight="semibold" color="primary.700" mb={1}>
                <FormattedMessage id="checklist_country" defaultMessage="Country" />
              </Text>
              <CountryCombobox
                countries={countriesList}
                value={countriesList.find((c) => c.code === effectiveCountryCode) ?? null}
                onChange={(c) => setCountryCode(c?.code ?? '')}
              />
            </Box>
          ) : everyone ? null : effectiveCountryCode && countriesList.length > 0 ? (
            <Box>
              <Text fontSize="sm" fontWeight="semibold" color="primary.700" mb={1}>
                <FormattedMessage id="checklist_country" defaultMessage="Country" />
              </Text>
              <CountryCombobox
                countries={countriesList}
                value={
                  countriesList.find((c) => c.code === effectiveCountryCode) ?? {
                    code: effectiveCountryCode,
                    name: effectiveCountryCode,
                  }
                }
                onChange={(c) => {
                  if (c?.code) setCountryCode(c.code);
                }}
              />
            </Box>
          ) : (
            <Text fontSize="sm" color="primary.700">
              <FormattedMessage
                id="trouble_spots_set_country"
                defaultMessage="Set your country in profile to filter by your checklist."
              />
            </Text>
          )}
          {everyone ? null : (
            <Flex align="center" justify="space-between" gap={4}>
              <Text fontSize="sm" color="primary.700" flex={1}>
                <FormattedMessage
                  id="trouble_spots_include_fixed"
                  defaultMessage="Show fixed birds & pairs"
                />
              </Text>
              <Switch.Root
                checked={includeFixed}
                onCheckedChange={(e: { checked: boolean }) => setIncludeFixed(e.checked === true)}
                colorPalette="primary"
              >
                <Switch.HiddenInput />
                <Switch.Control />
              </Switch.Root>
            </Flex>
          )}
          <Flex gap={2} role="tablist">
            {([
              { key: 'species' as const, label: speciesTabLabel, count: visibleSpecies.length },
              { key: 'pairs' as const, label: pairsTabLabel, count: visiblePairs.length },
              { key: 'flocks' as const, label: flocksTabLabel, count: flocks.length },
            ]).map((tab) => (
              <Button
                key={tab.key}
                flex={1}
                minW={0}
                px={2}
                fontSize={{ base: 'sm', md: 'md' }}
                whiteSpace="nowrap"
                role="tab"
                aria-selected={activeTab === tab.key}
                variant={activeTab === tab.key ? 'solid' : 'outline'}
                colorPalette="primary"
                bg={activeTab === tab.key ? 'primary.500' : undefined}
                onClick={() => selectTab(tab.key)}
              >
                {tab.label} ({tab.count})
              </Button>
            ))}
          </Flex>

          {error ? (
            <Text color="red.600" fontSize="sm">
              {error}
            </Text>
          ) : null}

          {activeTab !== 'species' ? (
            <VStack gap={3} align="stretch">
              <Flex
                align="center"
                gap={3}
                px={4}
                py={4}
                borderRadius="xl"
                bg="secondary.700"
                cursor="pointer"
                onClick={() => navigate('/trouble-spots/custom')}
                data-testid="trouble-spots-custom-create"
              >
                <Box flex={1} minW={0}>
                  <Text fontWeight="bold" color="white">
                    <FormattedMessage
                      id="trouble_spots_custom_create"
                      defaultMessage="Create your own pick"
                    />
                  </Text>
                  <Text fontSize="xs" color="secondary.100" mt={0.5}>
                    <FormattedMessage
                      id="trouble_spots_custom_intro"
                      defaultMessage="Pick 2 to 6 birds and quiz yourself on just those."
                    />
                  </Text>
                </Box>
                <Button size="sm" bg="white" color="secondary.700" _hover={{ bg: 'secondary.50' }} flexShrink={0}>
                  <FormattedMessage
                    id="trouble_spots_custom_create_button"
                    defaultMessage="Create"
                  />
                </Button>
              </Flex>
              {customPicksForTab.map((pick) => {
                const busy = startingCustomKey === pick.key;
                return (
                  <Flex
                    key={pick.key}
                    align="center"
                    gap={3}
                    p={3}
                    borderRadius="xl"
                    borderWidth="1px"
                    borderColor="primary.200"
                    bg="primary.50"
                    cursor="pointer"
                    _hover={{ borderColor: 'primary.500' }}
                    onClick={(e: React.MouseEvent) => {
                      if (!(e.target as HTMLElement).closest('button') && startingCustomKey == null) {
                        void handlePracticeCustom(pick);
                      }
                    }}
                  >
                    <Box flex={1} minW={0}>
                      <Text
                        as="span"
                        fontSize="2xs"
                        fontWeight="extrabold"
                        color="primary.700"
                        bg="primary.50"
                        borderWidth="1px"
                        borderColor="primary.500"
                        borderRadius="md"
                        px={2}
                        py={0.5}
                        mb={1}
                        display="inline-block"
                      >
                        <FormattedMessage id="trouble_spots_custom_badge" defaultMessage="Your pick" />
                      </Text>
                      {pick.species.map((member) => (
                        <Text key={member.id} fontWeight="semibold" lineClamp={1}>
                          {speciesNameById(member.id, member.name)}
                        </Text>
                      ))}
                    </Box>
                    <Flex direction="column" gap={2} flexShrink={0}>
                      <Button
                        size="sm"
                        colorPalette="primary"
                        loading={busy}
                        disabled={startingCustomKey != null && !busy}
                        onClick={() => void handlePracticeCustom(pick)}
                      >
                        <FormattedMessage
                          id="trouble_spots_practice_species"
                          defaultMessage="Practice"
                        />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        colorPalette="primary"
                        disabled={busy}
                        onClick={() => setCustomPicks(removeCustomPick(pick.key))}
                      >
                        <FormattedMessage id="trouble_spots_custom_remove" defaultMessage="Remove" />
                      </Button>
                    </Flex>
                  </Flex>
                );
              })}
            </VStack>
          ) : null}

          {activeTab === 'species' ? (
            visibleSpecies.length === 0 ? (
              <Text color="primary.700">
                <FormattedMessage id="trouble_spots_no_species" defaultMessage="No species yet." />
              </Text>
            ) : (
              <VStack gap={3} align="stretch">
                {visibleSpecies.map((row) => {
                  const busy = startingSpeciesId === row.species_id;
                  return (
                    <Flex
                      key={row.species_id}
                      align="center"
                      gap={3}
                    p={3}
                    borderRadius="xl"
                    borderWidth="1px"
                    borderColor="primary.200"
                    bg="primary.50"
                      _hover={{ borderColor: 'primary.500' }}
                    >
                      <Box
                        as="button"
                        flex={1}
                        minW={0}
                        display="flex"
                        alignItems="center"
                        gap={3}
                        textAlign="left"
                        bg="transparent"
                        cursor="pointer"
                        onClick={() =>
                          everyone
                            ? void handlePracticeSpecies(row.species_id)
                            : navigate(
                            `/trouble-spots/species/${row.species_id}${
                              effectiveCountryCode
                                ? `?country=${encodeURIComponent(effectiveCountryCode)}`
                                : ''
                            }`,
                            { state: { species: row } },
                          )
                        }
                      >
                        <SpeciesCoverThumb
                          speciesId={row.species_id}
                          initialUrl={row.illustration_url}
                          size={SPECIES_THUMB}
                          alt={row.name_translated || row.name}
                        />
                        <Box flex={1} minW={0}>
                          <Text fontWeight="semibold" fontSize="sm" lineClamp={1}>
                            <SpeciesName species={troubleSpotSpecies(row, allSpecies)} />
                          </Text>
                          <Text fontSize="xs" color="primary.700" lineClamp={1}>
                            {row.name_latin}
                          </Text>
                          {row.fixed ? (
                            <Text
                              as="span"
                              fontSize="2xs"
                              fontWeight="extrabold"
                              color="green.700"
                              bg="green.50"
                              borderWidth="1px"
                              borderColor="green.600"
                              borderRadius="md"
                              px={2}
                              py={0.5}
                              mt={1}
                              display="inline-block"
                            >
                              <FormattedMessage id="trouble_spots_pair_fixed" defaultMessage="FIXED!" />
                            </Text>
                          ) : null}
                          <Text fontSize="xs" color="primary.600" mt={0.5}>
                            <FormattedMessage
                              id="trouble_spots_correct_rate"
                              defaultMessage="{rate} correct"
                              values={{ rate: formatRate(row.correct_rate) }}
                            />
                            {' · '}
                            <FormattedMessage
                              id="trouble_spots_wrong_rate"
                              defaultMessage="{wrong}/{shown} · {rate} wrong"
                              values={{
                                wrong: row.wrongly_answered,
                                shown: row.times_shown,
                                rate: formatRate(row.error_rate),
                              }}
                            />
                          </Text>
                        </Box>
                        {everyone ? null : (
                          <Text fontSize="2xl" color="primary.500" flexShrink={0}>
                            ›
                          </Text>
                        )}
                      </Box>
                      <Button
                        size="xs"
                        colorPalette="primary"
                        flexShrink={0}
                        loading={busy}
                        disabled={startingSpeciesId != null && !busy}
                        onClick={() => void handlePracticeSpecies(row.species_id)}
                      >
                        <FormattedMessage
                          id="trouble_spots_practice_species"
                          defaultMessage="Practice"
                        />
                      </Button>
                    </Flex>
                  );
                })}
              </VStack>
            )
          ) : activeTab === 'flocks' ? (
            flocks.length === 0 ? (
              <Text color="primary.700">
                <FormattedMessage id="trouble_spots_no_flocks" defaultMessage="No mixed-up flocks yet." />
              </Text>
            ) : (
              <VStack gap={3} align="stretch">
                {flocks.map((flock) => {
                  const flockKey = flock.species.map((member) => member.species_id).join('-');
                  const busy = startingFlockKey === flockKey;
                  return (
                    <Flex
                      key={flockKey}
                      align="center"
                      gap={3}
                    p={3}
                    borderRadius="xl"
                    borderWidth="1px"
                    borderColor="primary.200"
                    bg="primary.50"
                      cursor="pointer"
                      _hover={{ borderColor: 'primary.500' }}
                      onClick={(e: React.MouseEvent) => {
                        if (!(e.target as HTMLElement).closest('button') && startingFlockKey == null) {
                          void handlePracticeFlock(flock);
                        }
                      }}
                    >
                      <Box flex={1} minW={0}>
                        {flock.species.map((member) => (
                          <Text key={member.species_id} fontWeight="semibold" lineClamp={1}>
                            {speciesNameById(
                              member.species_id,
                              member.name_translated || member.name,
                              member.name_nl,
                            )}
                          </Text>
                        ))}
                        <Text fontSize="sm" color="primary.700" mt={1}>
                          <FormattedMessage
                            id="trouble_spots_flock_summary"
                            defaultMessage="{count} mix-ups between {species} birds"
                            values={{ count: flock.total_wrong, species: flock.species.length }}
                          />
                        </Text>
                      </Box>
                      <Button
                        size="sm"
                        colorPalette="primary"
                        flexShrink={0}
                        loading={busy}
                        disabled={startingFlockKey != null && !busy}
                        onClick={() => void handlePracticeFlock(flock)}
                      >
                        <FormattedMessage
                          id="trouble_spots_practice_species"
                          defaultMessage="Practice"
                        />
                      </Button>
                    </Flex>
                  );
                })}
              </VStack>
            )
          ) : visiblePairs.length === 0 ? (
            <Text color="primary.700">
              <FormattedMessage id="trouble_spots_no_pairs" defaultMessage="No pairs yet." />
            </Text>
          ) : (
            <VStack gap={3} align="stretch">
              {visiblePairs.map((pair) => {
                const key = `${pair.low_id}-${pair.high_id}`;
                const busy = startingPairKey === key;
                return (
                  <Flex
                    key={key}
                    align="center"
                    gap={3}
                    p={3}
                    borderRadius="xl"
                    borderWidth="1px"
                    borderColor="primary.200"
                    bg="primary.50"
                    _hover={{ borderColor: 'primary.500' }}
                  >
                    <Box
                      as="button"
                      flex={1}
                      minW={0}
                      textAlign="left"
                      bg="transparent"
                      cursor="pointer"
                      border="none"
                      p={0}
                      display="flex"
                      alignItems="center"
                      gap={3}
                      onClick={() =>
                        everyone
                          ? void handlePracticePair(pair)
                          : navigate(`/trouble-spots/pair/${pair.low_id}/${pair.high_id}${countryQuery}`, {
                          state: { pair },
                        })
                      }
                    >
                      <Box flex={1} minW={0}>
                      <Flex align="flex-start" gap={2} flexWrap="wrap" mb={1}>
                        <Text fontWeight="semibold">
                          {pairDisplayName(
                            pair.low_name,
                            pair.low_name_nl,
                            pair.low_id,
                            allSpecies,
                            speciesLanguage || 'en',
                          )}
                          {' · '}
                          {pairDisplayName(
                            pair.high_name,
                            pair.high_name_nl,
                            pair.high_id,
                            allSpecies,
                            speciesLanguage || 'en',
                          )}
                        </Text>
                        {pair.fixed ? (
                          <Box
                            as="span"
                            px={2}
                            py={0.5}
                            borderRadius="md"
                            bg="green.50"
                            borderWidth="1px"
                            borderColor="green.600"
                            fontSize="xs"
                            fontWeight="800"
                            color="green.700"
                            letterSpacing="0.05em"
                            flexShrink={0}
                          >
                            <FormattedMessage id="trouble_spots_pair_fixed" defaultMessage="FIXED!" />
                          </Box>
                        ) : null}
                      </Flex>
                      <Text fontSize="sm" color="primary.700">
                        <FormattedMessage
                          id="trouble_spots_pair_wrong"
                          defaultMessage="{count} mix-ups"
                          values={{ count: pair.total_wrong }}
                        />
                      </Text>
                      </Box>
                      {everyone ? null : (
                        <Text fontSize="2xl" color="primary.500" flexShrink={0}>
                          ›
                        </Text>
                      )}
                    </Box>
                    <Button
                      size="sm"
                      colorPalette="primary"
                      flexShrink={0}
                      loading={busy}
                      disabled={startingPairKey != null && !busy}
                      onClick={() => void handlePracticePair(pair)}
                    >
                      <FormattedMessage
                        id="trouble_spots_practice_pair"
                        defaultMessage="Practice this pair"
                      />
                    </Button>
                  </Flex>
                );
              })}
            </VStack>
          )}
        </VStack>
      </Page.Body>
    </Page>
  );
}
