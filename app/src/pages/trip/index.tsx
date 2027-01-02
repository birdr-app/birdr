import { Box, Button, Flex, Heading, Link, Text } from '@chakra-ui/react';
import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import { countryCodeToFlag } from '../../api/birdrJourney';
import { unitKnown } from '../../core/trip-quiz';
import { fetchTrips, fetchTripProgress, loadTripState, tripSections, updateTripState, withTravelMonth, type TripContinent, type TripCountryLink, type TripRegion, type TripSummary, type TripUnit } from '../../api/trip';
import { Page } from '../../shared/components/layout';
import CountryCombobox from '../../components/country-combobox';
import { Kicker } from '../course/parts';
import { FoldedAbout, ProgressRing, TripBackLink, TripLoading, UnitRow } from './parts';
import { TripRequestForm } from './request';
import { TripMonthPicker, useTripMonth } from './month';
import { TripStory } from './story';
import { UnderConstruction } from '../../components/under-construction';
import { TripCelebration } from './celebration';
import { TripChecks } from './checks';
import { orderedUnits, tripComplete, tripNextStep, useRegionKnown, useTrip, useTripLang, useTripText } from './use-trip';
import { rememberTrip } from '../../core/current-trip';

/** /trips: the countries with Trip prep. */
export function TripListPage() {
  const t = useTripText();
  const lang = useTripLang();
  const navigate = useNavigate();
  const [trips, setTrips] = useState<TripSummary[] | null>(null);
  const [error, setError] = useState(false);
  const load = () => {
    setError(false);
    fetchTrips(lang)
      .then(setTrips)
      .catch(() => setError(true));
  };
  useEffect(load, [lang]);

  if (!trips) return <TripLoading error={error} onRetry={load} />;
  const continents: Record<TripContinent, string> = {
    europe: t('trip_continent_europe', 'Europe'),
    africa: t('trip_continent_africa', 'Africa'),
    asia: t('trip_continent_asia', 'Asia'),
    americas: t('trip_continent_americas', 'The Americas'),
    oceania: t('trip_continent_oceania', 'Oceania'),
    other: t('trip_continent_other', 'Elsewhere'),
  };
  const countryLinks = (countries: TripCountryLink[]) => (
    <Flex wrap="wrap" columnGap={4}>
      {countries.map((c) => (
        <Link asChild key={c.key} color="primary.800" fontWeight="600" py={1} textDecorationColor="primary.200">
          <RouterLink to={`/trips/${c.trip.country}`}>
            <Box as="span" aria-hidden="true" mr={1}>
              {countryCodeToFlag(c.code)}
            </Box>
            {c.name}
          </RouterLink>
        </Link>
      ))}
    </Flex>
  );
  const sections = tripSections(trips, lang);
  // Every country you can prepare for, also those that are part of a larger trip.
  const available = sections.flatMap((s) => [...s.countries, ...s.groups.flatMap((g) => g.countries)]);
  return (
    <Page>
      <Page.Header>
        <Heading color="gray.800" size="2xl">
          {t('trip_title', 'Trip prep')}
        </Heading>
      </Page.Header>
      <Page.Body>
        <Flex direction="column" gap={2} w="full" maxW="640px" mx="auto">
          <Text color="primary.800">
            {t('trip_list_intro', "Going abroad? Learn the birds before you go: first the kinds of birds, then the species, group by group. Birds you already know from other games count straight away.")}
          </Text>
          <CountryCombobox
            countries={available.map((c) => ({ code: c.code, name: c.name }))}
            value={null}
            onChange={(picked) => {
              const match = available.find((c) => c.code === picked?.code);
              if (match) navigate(`/trips/${match.trip.country}`);
            }}
          />
          <UnderConstruction feature="Trip prep" lang={lang} />
          {sections.map((section) => (
            <Box key={section.continent} mt={5}>
              <Heading as="h2" size="2xl" color="primary.600" borderBottomWidth="3px" borderColor="primary.300" pb={1} mb={2}>
                {continents[section.continent]}
              </Heading>
              {section.countries.length ? countryLinks(section.countries) : null}
              {section.groups.map((group) => (
                // A trip over several countries is played as a whole: one link, its countries only named.
                <Link
                  asChild
                  key={group.trip.country}
                  display="block"
                  mt={2}
                  px={3}
                  py={2}
                  bg="white"
                  borderWidth="1px"
                  borderColor="primary.200"
                  borderRadius="lg"
                  textDecoration="none"
                  _hover={{ textDecoration: 'none', borderColor: 'primary.500' }}
                >
                  <RouterLink to={`/trips/${group.trip.country}`}>
                    <Flex align="center" justify="space-between" gap={2}>
                      <Text fontWeight="700" color="primary.800">
                        {group.trip.name}
                      </Text>
                      <Box as="span" aria-hidden="true" color="primary.500" fontSize="xl">
                        ›
                      </Box>
                    </Flex>
                    <Text fontSize="sm" fontWeight="400" color="primary.700">
                      {group.countries.map((c) => c.name).join(', ')}
                    </Text>
                  </RouterLink>
                </Link>
              ))}
            </Box>
          ))}
          <TripRequestForm />
        </Flex>
      </Page.Body>
    </Page>
  );
}

/** /trips/:country: the trip's home, with the main progress number and what to do next. */
export function TripHomePage() {
  const { country: countryParam = '' } = useParams();
  const country = countryParam.toUpperCase();
  const t = useTripText();
  const lang = useTripLang();
  const navigate = useNavigate();
  const { trip: baseTrip, error, reload, local, setLocal, known, knownGroups, progress } = useTrip(country);
  const travel = useTripMonth(country);
  // In a travel month the first day holds the birds that are likely then (not the migrants that have left).
  const trip = useMemo(() => (baseTrip ? withTravelMonth(baseTrip, travel.firstDay) : baseTrip), [baseTrip, travel.firstDay]);
  const [showKnown, setShowKnown] = useState(false);
  const regionKnown = useRegionKnown(trip?.regions ?? []);
  // On a region pack: whether the player added it to the country's trip (stored with the country).
  const [inParent, setInParent] = useState<boolean | null>(null);
  useEffect(() => {
    if (trip?.parent) setInParent(loadTripState(trip.parent).regions.includes(country));
  }, [trip?.parent, country]);

  // The trip you opened last is the one the home screen follows.
  const opened = trip ? trip.parent || country : null;
  useEffect(() => {
    if (opened) rememberTrip(opened);
  }, [opened]);

  if (!trip) return <TripLoading error={error} onRetry={reload} />;

  const codes = Object.keys(trip.species);
  const knownCount = codes.filter((c) => known.has(c)).length;
  const endemicCodes = codes.filter((c) => trip.species[c].endemic);
  const endemicsKnown = endemicCodes.filter((c) => known.has(c)).length;
  const done = new Set(local.units_done);
  const units = orderedUnits(trip, knownGroups);
  const unitImage = (unit: TripUnit) => trip.species[unit.species[0]]?.images[0]?.url;
  const knownIn = (unit: TripUnit) => unit.species.filter((c) => known.has(c)).length;
  // A unit counts as done when it was played, or when the player knows every bird in it already.
  const isDone = (unit: TripUnit) => done.has(unit.slug) || unitKnown(unit.species, known);
  const openUnits = units.filter((u) => !unitKnown(u.species, known));
  const knownUnits = units.filter((u) => unitKnown(u.species, known));
  const knownUnitBirds = knownUnits.reduce((n, u) => n + u.species.length, 0);
  const familiesDone = local.families_done || trip.groups.every((g) => knownGroups.has(g.slug));
  // A region pack adds birds to the country's trip: no families, first day or endemics of its own.
  const isPack = !!trip.parent;
  const regions = trip.regions ?? [];
  // Regions the player added count in the main total and percentage.
  const added = regions.filter((r) => local.regions.includes(r.country));
  const totalSpecies = codes.length + added.reduce((n, r) => n + r.species_count, 0);
  const totalKnown = knownCount + added.reduce((n, r) => n + Math.min(regionKnown[r.country] ?? 0, r.species_count), 0);
  const toggleRegion = (code: string) =>
    setLocal(
      updateTripState(country, (s) => ({
        ...s,
        regions: s.regions.includes(code) ? s.regions.filter((r) => r !== code) : [...s.regions, code],
      }))
    );
  const toggleInParent = () => {
    if (!trip.parent) return;
    const state = updateTripState(trip.parent, (s) => ({
      ...s,
      regions: s.regions.includes(country) ? s.regions.filter((r) => r !== country) : [...s.regions, country],
    }));
    setInParent(state.regions.includes(country));
  };
  // Plus: birds an Advanced game asks about that the trip doesn't teach yet.
  const plusOpen = (trip.plus?.units ?? []).filter((u) => !isDone(u));
  const plusImage = (unit: TripUnit) => trip.plus?.species[unit.species[0]]?.images[0]?.url;
  const lookalikes = trip.lookalikes ?? [];
  const lookalikesKnown = lookalikes.filter((p) => known.has(p.here)).length;
  const lookalikeImage = lookalikes.length
    ? (trip.home_species?.[lookalikes[0].home] ?? trip.species[lookalikes[0].home])?.images[0]?.url
    : undefined;

  // What to do next: the first day, the families, the lookalikes, then the next unit.
  let next: { label: string; title: string; go: () => void } | null = null;
  const step = tripNextStep(trip, local, known, knownGroups);
  // After the country's own units: the regions the player added, in order.
  const region = added.find((r) => (regionKnown[r.country] ?? 0) < r.species_count);
  if (step?.kind === 'families') {
    next = { label: t('trip_next', 'Next'), title: t('trip_families_title', 'Meet the families'), go: () => navigate(`/trips/${country}/families`) };
  } else if (step?.kind === 'lookalikes') {
    next = { label: t('trip_next', 'Next'), title: t('trip_lookalikes_title', 'Lookalikes from home'), go: () => navigate(`/trips/${country}/lookalikes`) };
  } else if (step) {
    next = {
      label: step.kind === 'first_day' ? t('trip_start_here', 'Start here') : t('trip_next', 'Next'),
      title: step.unit.title,
      go: () => navigate(`/trips/${country}/units/${step.unit.slug}`),
    };
  } else if (region) {
    next = { label: t('trip_next', 'Next'), title: region.name, go: () => navigate(`/trips/${region.country}`) };
  }

  return (
    <Page>
      <Page.Header>
        <Heading color="gray.800" size="2xl">
          {countryCodeToFlag(trip.parent || country)}{' '}
          {t('trip_get_ready', 'Get ready for {country}', { country: isPack ? `${trip.parent_name}: ${trip.name}` : trip.name })}
        </Heading>
      </Page.Header>
      <Page.Body>
        <Flex direction="column" gap={3} w="full" maxW="640px" mx="auto">
          {trip.parent ? <TripBackLink to={trip.parent} name={trip.parent_name ?? trip.parent} /> : null}
          <Flex align="center" gap={4} bg="secondary.700" borderRadius="xl" p={4}>
            <ProgressRing value={totalSpecies ? totalKnown / totalSpecies : 0} />
            <Box flex={1} minW={0}>
              <Text color="white" fontSize="lg" fontWeight="700">
                {t('trip_known_count', '{known} of {total} species', { known: totalKnown, total: totalSpecies })}
              </Text>
              {added.length ? (
                <Text color="secondary.100" fontSize="sm">
                  {t('trip_with_regions', 'With {regions}', { regions: added.map((r) => r.name).join(', ') })}
                </Text>
              ) : null}
              <Text color="secondary.100" fontSize="sm">
                {endemicCodes.length ? `${t('trip_endemics_count', 'Endemics {known}/{total}', { known: endemicsKnown, total: endemicCodes.length })} · ` : ''}
                {t('trip_units_count', 'Units {done}/{total}', {
                  done: trip.units.filter(isDone).length,
                  total: trip.units.length,
                })}
              </Text>
              {progress && progress.known.length > 0 && knownCount > 0 ? (
                <Text color="secondary.100" fontSize="xs" mt={1}>
                  {t('trip_known_hint', 'Includes birds you answered right in other games.')}
                </Text>
              ) : null}
            </Box>
          </Flex>

          {next ? (
            <Box bg="white" borderRadius="xl" p={4} borderWidth="2px" borderColor="primary.200">
              <Kicker>{next.label}</Kicker>
              <Text fontSize="xl" fontWeight="700" color="primary.800" mb={3}>
                {next.title}
              </Text>
              <Button colorPalette="primary" w="full" onClick={next.go}>
                {t('trip_continue', 'Continue')}
              </Button>
            </Box>
          ) : null}
          {tripComplete(trip, known, knownGroups, local) ? (
            <TripCelebration country={trip.parent || country} name={trip.parent_name || trip.name} />
          ) : !next ? (
            <Box bg="white" borderRadius="xl" p={4} borderWidth="2px" borderColor="primary.200">
              <Text fontSize="xl" fontWeight="700" color="primary.800">
                {t('trip_all_done', "You've done every unit. Have a great trip.")}
              </Text>
            </Box>
          ) : null}

          {isPack && inParent !== null ? (
            <Flex align="center" gap={3} bg="white" borderRadius="xl" p={3} borderWidth="1px" borderColor="primary.200">
              <Text flex={1} fontSize="sm" color="primary.800">
                {inParent
                  ? t('trip_region_in_parent', 'These birds count in your {country} total.', { country: trip.parent_name ?? '' })
                  : t('trip_region_add_hint', 'Going here? Add these birds to your {country} total.', { country: trip.parent_name ?? '' })}
              </Text>
              <Button size="sm" colorPalette="primary" variant={inParent ? 'outline' : 'solid'} onClick={toggleInParent} flexShrink={0}>
                {inParent ? t('trip_region_remove', 'Remove') : t('trip_region_add', 'Add')}
              </Button>
            </Flex>
          ) : null}

          <TripChecks country={country} trip={trip} local={local} known={known} />

          <FoldedAbout folded={!isPack && familiesDone}>
            {trip.intro ? <Text color="primary.800">{trip.intro}</Text> : null}
            <TripStory trip={trip} />
          </FoldedAbout>
          <UnderConstruction feature="Trip prep" lang={lang} />

          {!isPack ? (
            <Text fontSize="lg" fontWeight="700" color="primary.800" mt={2}>
              {t('trip_start_section', 'Get started')}
            </Text>
          ) : null}
          {!isPack ? <UnitRow
            title={trip.first_day.title}
            subtitle={`${knownIn(trip.first_day)}/${trip.first_day.species.length}`}
            image={unitImage(trip.first_day)}
            known={knownIn(trip.first_day)}
            total={trip.first_day.species.length}
            done={isDone(trip.first_day)}
            onClick={() => navigate(`/trips/${country}/units/${trip.first_day.slug}`)}
          /> : null}
          {!isPack ? <UnitRow
            title={t('trip_families_title', 'Meet the families')}
            subtitle={t('trip_groups_count', '{count} groups', { count: trip.groups.length })}
            image={trip.species[trip.groups[0]?.species[0]]?.images[0]?.url}
            known={knownGroups.size ? trip.groups.filter((g) => knownGroups.has(g.slug)).length : 0}
            total={trip.groups.length}
            done={familiesDone}
            onClick={() => navigate(`/trips/${country}/families`)}
          /> : null}
          {lookalikes.length ? (
            <UnitRow
              title={t('trip_lookalikes_title', 'Lookalikes from home')}
              subtitle={t('trip_pairs_count', '{count, plural, one {# pair} other {# pairs}}', { count: lookalikes.length })}
              image={lookalikeImage}
              known={lookalikesKnown}
              total={lookalikes.length}
              done={local.lookalikes_done}
              onClick={() => navigate(`/trips/${country}/lookalikes`)}
            />
          ) : null}
          {endemicCodes.length && trip.endemics.units.length ? (
            <UnitRow
              title={t('trip_endemics_title', 'Endemics of {country}', { country: trip.name })}
              subtitle={`${endemicsKnown}/${endemicCodes.length}`}
              image={trip.species[endemicCodes[0]]?.images[0]?.url}
              known={endemicsKnown}
              total={endemicCodes.length}
              done={trip.endemics.units.every((u) => done.has(u.slug))}
              onClick={() => navigate(`/trips/${country}/endemics`)}
            />
          ) : null}


          {travel.hasData ? (
            <TripMonthPicker
              month={travel.month}
              setMonth={travel.setMonth}
              inCount={Object.keys(trip.species).filter(travel.inSeason).length}
              total={Object.keys(trip.species).length}
            />
          ) : null}
          <Text fontSize="lg" fontWeight="700" color="primary.800" mt={2}>
            {t('trip_units_section', 'Units')}
          </Text>
          <Text fontSize="sm" color="primary.700">
            {t('trip_units_hint', 'Groups that are new to you come first.')}
          </Text>
          {[...openUnits, ...(showKnown ? knownUnits : [])].map((unit) => (
            <UnitRow
              key={unit.slug}
              title={unit.title}
              subtitle={`${knownIn(unit)}/${unit.species.length}${travel.month ? ` · ${unit.species.filter(travel.inSeason).length} ${t('trip_month_likely', 'likely')}` : ''}`}
              image={unitImage(unit)}
              known={knownIn(unit)}
              total={unit.species.length}
              done={isDone(unit)}
              highlight={next?.title === unit.title}
              onClick={() => navigate(`/trips/${country}/units/${unit.slug}`)}
            />
          ))}
          {knownUnits.length ? (
            <Button variant="ghost" colorPalette="primary" size="sm" onClick={() => setShowKnown(!showKnown)}>
              {showKnown
                ? t('trip_hide_known_units', 'Hide the units you know')
                : t('trip_show_known_units', 'You already know every bird in {count, plural, one {# unit} other {# units}} ({birds} birds). Show them', {
                    count: knownUnits.length,
                    birds: knownUnitBirds,
                  })}
            </Button>
          ) : null}
          {regions.length ? (
            <>
              <Text fontSize="lg" fontWeight="700" color="primary.800" mt={2}>
                {t('trip_regions_section', 'Regions')}
              </Text>
              <Text fontSize="sm" color="primary.700">
                {t('trip_regions_hint', 'More birds for the places you visit. Add a region and its birds count in your {country} total.', { country: trip.name })}
              </Text>
              {regions.map((region) => {
                const isAdded = local.regions.includes(region.country);
                return (
                  <Flex key={region.country} align="center" gap={2}>
                    <Flex flex={1} minW={0} direction="column">
                      <UnitRow
                        title={region.name}
                        image={region.image ?? undefined}
                        subtitle={t('trip_region_species', '{count} extra species', { count: region.species_count })}
                        known={regionKnown[region.country] ?? 0}
                        total={region.species_count}
                        done={(regionKnown[region.country] ?? 0) >= region.species_count}
                        onClick={() => navigate(`/trips/${region.country}`)}
                      />
                    </Flex>
                    <Button
                      size="sm"
                      colorPalette="primary"
                      variant={isAdded ? 'solid' : 'outline'}
                      onClick={() => toggleRegion(region.country)}
                      flexShrink={0}
                      minW="76px"
                    >
                      {isAdded ? `✓ ${t('trip_region_added', 'Added')}` : `+ ${t('trip_region_add', 'Add')}`}
                    </Button>
                  </Flex>
                );
              })}
            </>
          ) : null}
          {plusOpen.length ? (
            <>
              <Text fontSize="lg" fontWeight="700" color="primary.800" mt={2}>
                {t('trip_plus_section', 'More birds for Advanced')}
              </Text>
              <Text fontSize="sm" color="primary.700">
                {t('trip_plus_hint', 'An Advanced game also asks about these birds. Learn them too, then play Advanced.')}
              </Text>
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
                  onClick={() => navigate(`/trips/${country}/units/${unit.slug}`)}
                />
              ))}
              {plusOpen.length > 3 ? (
                <Text fontSize="sm" color="primary.700">
                  {t('trip_plus_more', '{count, plural, one {# more unit} other {# more units}} after these.', { count: plusOpen.length - 3, birds: plusOpen.slice(3).reduce((n, u) => n + u.species.length, 0) })}
                </Text>
              ) : null}
            </>
          ) : null}
        </Flex>
      </Page.Body>
    </Page>
  );
}

export default TripHomePage;
