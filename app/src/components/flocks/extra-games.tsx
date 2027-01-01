import React, { useState } from 'react';
import { Box, Button, Flex, Heading, Text, VStack } from '@chakra-ui/react';
import { FormattedMessage, useIntl } from 'react-intl';
import { useNavigate } from 'react-router-dom';
import { getSharedGamePath, type FlockExtraGame } from '../../api/sharedGames';
import { SharedGameStatus, useSharedGameSummary } from '../shared-games/shared-game-bits';
import { timeLeftLabel } from './time-left';

/** An open challenge: click to play it, or to see how everyone did. */
function ExtraGameRow({ game }: { game: FlockExtraGame }) {
  const navigate = useNavigate();
  const intl = useIntl();
  const summary = useSharedGameSummary(game.game);
  const played = game.my_attempt?.completed;
  const players = !game.participants
    ? intl.formatMessage({ id: 'shared_game_nobody_played', defaultMessage: 'Nobody played yet' })
    : game.participants === 1
      ? intl.formatMessage({ id: 'flock_players_one', defaultMessage: '1 player' })
      : intl.formatMessage({ id: 'flock_players', defaultMessage: '{count} players' }, { count: game.participants });
  const left = timeLeftLabel(game.ends_at, intl);
  return (
    <Box
      as="button"
      onClick={() => navigate(getSharedGamePath(game.token))}
      display="grid"
      gridTemplateColumns="minmax(0, 1fr) auto"
      alignItems="center"
      gap={3}
      w="100%"
      textAlign="left"
      borderWidth="1px"
      borderRadius="lg"
      px={3}
      py={2}
      bg="white"
      cursor="pointer"
      data-testid="flock-extra-game"
    >
      <Box minW={0}>
        <Text fontWeight="700" truncate>
          <FormattedMessage id="flock_home_challenge_title" defaultMessage="{name}'s challenge" values={{ name: game.owner_name }} />
        </Text>
        <Text fontSize="sm" color="gray.600">{summary}</Text>
        {left ? (
          <Text fontSize="sm" color="gray.600">{`${players} - ${left}`}</Text>
        ) : (
          // A challenge without an end date says who has to finish it instead.
          <>
            <Text fontSize="sm" color="gray.600">{players}</Text>
            <SharedGameStatus isOpen={game.is_open} endsAt={game.ends_at} ownerName={game.owner_name} fontSize="sm" />
          </>
        )}
      </Box>
      {played ? (
        <Text fontWeight="700" color="primary.700">{game.my_attempt!.correct_count}/{game.game.length} ›</Text>
      ) : (
        <Box bg="primary.500" color="white" borderRadius="md" px={4} py={2} fontSize="sm" fontWeight="700">
          <FormattedMessage id="shared_game_play" defaultMessage="Play now" />
        </Box>
      )}
    </Box>
  );
}

/** How many finished games show before "Show all". */
const FINISHED_PREVIEW = 5;

/** One compact line per finished game: title, details, and your score. */
function FinishedGameRow({ game }: { game: FlockExtraGame }) {
  const navigate = useNavigate();
  const intl = useIntl();
  const summary = useSharedGameSummary(game.game);
  const players = intl.formatMessage(
    {
      id: 'flock_extra_game_meta',
      defaultMessage: '{count, plural, =0 {Nobody played yet} one {# player} other {# players}}',
    },
    { count: game.participants },
  );
  const finished = game.finished_at
    ? intl.formatDate(game.finished_at, { day: 'numeric', month: 'short' })
    : null;
  const played = game.my_attempt?.completed;
  return (
    <Box
      as="button"
      onClick={() => navigate(getSharedGamePath(game.token))}
      // Grid with a minmax(0, 1fr) text column: the truncated lines may not widen the page.
      display="grid"
      gridTemplateColumns="minmax(0, 1fr) auto auto"
      alignItems="center"
      gap={3}
      w="100%"
      textAlign="left"
      px={3}
      py={2}
      borderBottomWidth="1px"
      borderColor="gray.100"
      _hover={{ bg: 'gray.50' }}
      data-testid="flock-finished-game"
    >
      <Box minW={0}>
        <Text fontWeight="600" fontSize="sm" truncate>
          <FormattedMessage id="flock_home_challenge_title" defaultMessage="{name}'s challenge" values={{ name: game.owner_name }} />
        </Text>
        <Text fontSize="xs" color="gray.600" truncate>
          {[summary, players, finished].filter(Boolean).join(' · ')}
        </Text>
      </Box>
      {played ? (
        <Text fontSize="sm" fontWeight="600" color="primary.700" flexShrink={0}>
          {game.my_attempt!.correct_count}/{game.game.length}
        </Text>
      ) : null}
      <Text color="gray.400" flexShrink={0} aria-hidden>
        ›
      </Text>
    </Box>
  );
}

/** Finished games as a compact list: the most recent few, the rest behind "Show all". */
function FinishedGames({ games, total }: { games: FlockExtraGame[]; total: number }) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? games : games.slice(0, FINISHED_PREVIEW);
  return (
    <Box mt={4}>
      <Text fontSize="sm" fontWeight="700" color="gray.700" mb={2}>
        <FormattedMessage id="flock_extra_games_finished" defaultMessage="Finished" />
      </Text>
      <Box borderWidth="1px" borderRadius="lg" bg="white" overflow="hidden">
        {shown.map((game) => (
          <FinishedGameRow key={game.token} game={game} />
        ))}
      </Box>
      {games.length > FINISHED_PREVIEW ? (
        <Button size="sm" variant="ghost" colorPalette="primary" mt={1} onClick={() => setShowAll(!showAll)}>
          {showAll ? (
            <FormattedMessage id="flock_extra_games_show_fewer" defaultMessage="Show fewer" />
          ) : (
            <FormattedMessage
              id="flock_extra_games_show_all"
              defaultMessage="Show all finished games ({count})"
              values={{ count: total }}
            />
          )}
        </Button>
      ) : null}
    </Box>
  );
}

/** The flock's challenges: open ones as cards, finished ones behind History. */
export function FlockExtraGames({
  games,
  finishedTotal,
  showFinished,
  onCreate,
  onToggleHistory,
}: {
  games: FlockExtraGame[];
  finishedTotal?: number;
  showFinished: boolean;
  onCreate: () => void;
  onToggleHistory: () => void;
}) {
  const open = games.filter((game) => game.is_open);
  const finished = games.filter((game) => !game.is_open);
  return (
    <Box>
      <Heading size="md" mb={3}>
        <FormattedMessage id="flock_home_challenges" defaultMessage="Challenges" />
      </Heading>
      {open.length ? (
        <VStack align="stretch" gap={2} mb={3}>
          {open.map((game) => (
            <ExtraGameRow key={game.token} game={game} />
          ))}
        </VStack>
      ) : null}
      <Flex gap={3} mb={4}>
        <Button flex="1" colorPalette="primary" onClick={onCreate}>
          <FormattedMessage id="flock_home_create_challenge" defaultMessage="Create challenge" />
        </Button>
        <Button flex="1" variant={showFinished ? 'subtle' : 'outline'} colorPalette="primary" onClick={onToggleHistory} aria-pressed={showFinished}>
          <FormattedMessage id="flock_home_history" defaultMessage="History" />
        </Button>
      </Flex>
      {showFinished ? (
        <Box mb={6}>
          {finished.length ? (
            <FinishedGames games={finished} total={Math.max(finishedTotal ?? 0, finished.length)} />
          ) : (
            <Text fontSize="sm" color="gray.600">
              <FormattedMessage id="flock_home_no_history" defaultMessage="No finished games yet." />
            </Text>
          )}
        </Box>
      ) : null}
    </Box>
  );
}
