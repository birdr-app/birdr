import { Box, Button, Heading, Text } from '@chakra-ui/react';
import { useEffect, useState } from 'react';
import { FormattedMessage } from 'react-intl';
import { useNavigate } from 'react-router-dom';
import { fetchTroubleSpots, type TroubleSpotsResponse } from '../api/practice';
import { trickyRows } from '../core/tricky-rows';
import { useCachedState } from '../core/home-cache';

/** Home card with the player's worst mix-ups; renders nothing while there is nothing to fix. */
export function TrickyBirdsCard({ countryCode, language }: { countryCode?: string; language: string }) {
  const navigate = useNavigate();
  const [data, setData] = useCachedState<TroubleSpotsResponse | null>(`tricky:${countryCode}:${language}`, null);

  useEffect(() => {
    let cancelled = false;
    fetchTroubleSpots(countryCode, language)
      .then((response) => {
        if (!cancelled) setData(response);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [countryCode, language]);

  const { kind, rows } = trickyRows(data, language);
  if (!rows.length) return null;
  const open = () => navigate('/trouble-spots');

  return (
    <Box bg="#F1F5DC" borderRadius="xl" p={4} data-testid="home-tricky-birds">
      <Heading as="h3" size="md" color="primary.800">
        <FormattedMessage id="trouble_spots" defaultMessage="My tricky birds" />
      </Heading>
      <Text fontSize="sm" color="primary.800" mb={2}>
        <FormattedMessage id="home_tricky_hint" defaultMessage="Birds you mix up" />
      </Text>
      {rows.map((row) => (
        <Button
          key={row.key}
          onClick={open}
          variant="ghost"
          bg="white"
          w="full"
          height="auto"
          py={2}
          px={3}
          mb={2}
          borderRadius="lg"
          whiteSpace="normal"
          justifyContent="flex-start"
          textAlign="left"
        >
          <Box>
            <Text fontWeight="700" color="primary.800">
              {row.name}
            </Text>
            <Text fontSize="sm" color="primary.800">
              {kind === 'pairs' ? (
                <FormattedMessage id="trouble_spots_pair_wrong" defaultMessage="{count} mix-ups" values={{ count: row.count }} />
              ) : (
                <FormattedMessage id="home_tricky_missed" defaultMessage="Missed {count} times" values={{ count: row.count }} />
              )}
            </Text>
          </Box>
        </Button>
      ))}
      <Button onClick={open} w="full" bg="#B9CC5E" color="primary.800" fontWeight="700" _hover={{ bg: '#AABF4F' }}>
        <FormattedMessage id="trouble_spots_practice_species" defaultMessage="Practice" />
      </Button>
    </Box>
  );
}
