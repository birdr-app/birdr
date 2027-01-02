import { Button, Flex, Spinner, Text } from '@chakra-ui/react';
import { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  countryCodeToFlag,
  createBirdrJourneyPlayer,
  findBirdrJourneys,
  getStoredBirdrJourneyPlayerToken,
  levelTitle,
  startBirdrJourney,
  type BirdrJourneyListItem,
} from '../api/birdrJourney';
import AppContext from '../core/app-context';
import { useAuthProfile } from '../core/auth-profile-context';
import { pickCountryJourney } from '../core/country-journey';
import { getChallengeCountryName } from '../data/country-names-nl';
import { useTripText } from '../pages/trip/use-trip';
import { BirdrArtImage } from './birdr-art-image';
import { BirdrLevelImage } from './birdr-level-image';
import { useCachedState } from '../core/home-cache';

/** The Country challenge of one country: where you are in it, or one tap to start it. */
export function ChallengeCard({ countryCode, countryName, locale }: { countryCode: string; countryName: string; locale: string }) {
  const navigate = useNavigate();
  const t = useTripText();
  const { language } = useContext(AppContext);
  const { isAuthenticated } = useAuthProfile();
  const [found, setFound] = useCachedState<{ country: string; journey: BirdrJourneyListItem | null } | null>(`challenge:${countryCode}`, null);
  const [starting, setStarting] = useState(false);
  const [failed, setFailed] = useState('');

  useEffect(() => {
    let cancelled = false;
    findBirdrJourneys().then((journeys) => {
      if (!cancelled) setFound({ country: countryCode, journey: pickCountryJourney(journeys, countryCode) });
    });
    return () => {
      cancelled = true;
    };
  }, [countryCode, isAuthenticated]);

  if (found?.country !== countryCode) {
    return (
      <Flex w="full" justify="center" py={6}>
        <Spinner size="sm" color="primary.500" />
      </Flex>
    );
  }
  const { journey } = found;
  const start = async () => {
    setStarting(true);
    setFailed('');
    try {
      // A guest needs a player to hang the challenge on.
      if (!isAuthenticated && !getStoredBirdrJourneyPlayerToken() && !localStorage.getItem('player-token')) {
        await createBirdrJourneyPlayer('Guest', language || 'en');
      }
      await startBirdrJourney(countryCode);
      navigate(`/journey/${countryCode}`);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : 'Failed to start journey');
      setStarting(false);
    }
  };
  const name = journey ? getChallengeCountryName(journey.country, locale) : countryName;

  return (
    <>
      <Button
        onClick={journey ? () => navigate(`/journey/${journey.country.code}`) : start}
        loading={starting}
        colorPalette="secondary"
        height="auto"
        py={3}
        px={4}
        w="full"
        bg="secondary.700"
        borderWidth="2px"
        borderColor="secondary.400"
        borderRadius="xl"
        whiteSpace="normal"
        data-testid="home-challenge"
      >
        <Flex align="center" gap={3} width="full" textAlign="left">
          {journey ? (
            <BirdrLevelImage
              iconUrl={journey.current_level?.icon_url}
              sequence={journey.current_level?.sequence}
              variant="current"
              size={56}
              framed={false}
            />
          ) : (
            <BirdrArtImage filename="birdr-success.png" alt="" width="56px" height="56px" objectFit="contain" bg="transparent" overflow="visible" flexShrink={0} />
          )}
          <Flex direction="column" flex={1} minW={0}>
            <Text fontSize="lg" fontWeight="700" color="primary.50" lineClamp={2}>
              {(journey && levelTitle(journey.current_level, locale)) || t('country_challenge', 'Country challenge')}
            </Text>
            <Text fontSize="sm" fontWeight="600" color="primary.100">
              {journey
                ? `${countryCodeToFlag(journey.country.code)} ${name}`.trim()
                : t('home_start_challenge', 'Start {country} challenge', { country: name })}
            </Text>
          </Flex>
        </Flex>
      </Button>
      {failed ? <Text fontSize="sm" color="error.600">{failed}</Text> : null}
    </>
  );
}
