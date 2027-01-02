import { Box, Button, Flex, Heading, Spinner } from '@chakra-ui/react';
import { useContext, useEffect, useState } from 'react';
import { fetchTrips, type TripSummary } from '../api/trip';
import AppContext from '../core/app-context';
import { tripFor } from '../core/trip-for';
import { shortRegionName } from '../data/country-groups';
import { getCountryDisplayName } from '../data/country-names-nl';
import { useTripText } from '../pages/trip/use-trip';
import { UseCountries } from '../user/use-countries';
import { ChallengeCard } from './challenge-card';
import { HomeCountryShortcut } from './home-country-shortcut';
import { TripDashboard } from './home-dashboard';
import { useCachedState } from '../core/home-cache';

/**
 * The trip tab under the name of where you are going. Switching goes to the trip prep of that
 * country, or to its Country challenge when there is none.
 */
export function TripSection({
  country,
  locale,
  onSwitch,
  onRemove,
}: {
  country: string;
  locale: string;
  onSwitch: (country: string) => void;
  onRemove: () => void;
}) {
  const t = useTripText();
  const { country: gameCountry } = useContext(AppContext);
  const { countries } = UseCountries();
  const [trips, setTrips] = useCachedState<TripSummary[] | null>(`trips:${locale}`, null);
  useEffect(() => {
    fetchTrips(locale === 'nl' ? 'nl' : 'en').then(setTrips).catch(() => setTrips(trips ?? []));
  }, [locale]);

  const trip = trips ? tripFor(trips, country) : undefined;
  const countryName = (code: string) =>
    shortRegionName(getCountryDisplayName(countries.find((c) => c.code === code) ?? gameCountry, locale));
  const name = trip?.name ?? countryName(country);
  // Without the list of trips (offline) the dashboard shows its own retry.
  const prep = !trips || !trips.length || !!trip;

  return (
    <Flex direction="column" gap={4}>
      <Flex mt={2} align="center" justify="space-between" gap={3}>
        <Heading as="h2" size="lg" color="primary.800">
          {trips ? name : ''}
        </Heading>
        <HomeCountryShortcut
          countryCode={country}
          onPick={(picked) => onSwitch(tripFor(trips ?? [], picked.code)?.country ?? picked.code)}
        />
      </Flex>
      {!trips ? (
        <Flex justify="center" py={6}>
          <Spinner size="sm" color="primary.500" />
        </Flex>
      ) : prep ? (
        <TripDashboard key={country} country={country} onRemove={onRemove} />
      ) : (
        <>
          <ChallengeCard countryCode={country} countryName={countryName(country)} locale={locale} />
          <Box textAlign="center">
            <Button variant="ghost" colorPalette="primary" textDecoration="underline" onClick={onRemove}>
              {t('home_trip_remove', 'Remove from home')}
            </Button>
          </Box>
        </>
      )}
    </Flex>
  );
}
