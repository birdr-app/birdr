import React from 'react';
import { Box, Flex, Heading, Image, Text } from '@chakra-ui/react';
import { FormattedMessage, useIntl } from 'react-intl';
import { FaUserPlus } from 'react-icons/fa';
import type { FlockActivity, FlockFace } from '../../api/flocks';

/** Member faces; clicking them opens the member list. */
export function FlockFaces({
  faces,
  memberCount,
  onOpen,
  onInvite,
}: {
  faces: FlockFace[];
  memberCount: number;
  onOpen: () => void;
  onInvite: () => void;
}) {
  const intl = useIntl();
  const hidden = memberCount - faces.length;
  return (
    <Flex align="center" gap={2} mb={5}>
      <Flex
        as="button"
        align="center"
        gap={2}
        flexWrap="wrap"
        cursor="pointer"
        onClick={onOpen}
        aria-label={intl.formatMessage({ id: 'flocks_member_count', defaultMessage: '{count} members' }, { count: memberCount })}
      >
        {faces.map((face) =>
          face.avatar_url ? (
            <Image key={face.user_id} src={face.avatar_url} alt="" title={face.display_name} boxSize="40px" borderRadius="full" objectFit="cover" />
          ) : (
            <Flex key={face.user_id} title={face.display_name} boxSize="40px" borderRadius="full" bg="primary.100" color="primary.800" align="center" justify="center" fontSize="sm" fontWeight="700">
              {face.display_name.slice(0, 2)}
            </Flex>
          ),
        )}
        {/* A server without faces yet: the member count keeps the list reachable. */}
        {!faces.length ? (
          <Text fontSize="sm" color="primary.700">
            <FormattedMessage id="flocks_member_count" defaultMessage="{count} members" values={{ count: memberCount }} />
          </Text>
        ) : null}
        {faces.length && hidden > 0 ? <Text fontSize="sm" color="primary.700">+{hidden}</Text> : null}
      </Flex>
      <Flex
        as="button"
        boxSize="40px"
        borderRadius="full"
        borderWidth="1px"
        borderStyle="dashed"
        borderColor="primary.400"
        color="primary.700"
        align="center"
        justify="center"
        cursor="pointer"
        onClick={onInvite}
        aria-label={intl.formatMessage({ id: 'flocks_invite_members', defaultMessage: 'Invite members' })}
      >
        <FaUserPlus aria-hidden />
      </Flex>
    </Flex>
  );
}

const ACTIVITY_MESSAGES: Record<FlockActivity['type'], { id: string; defaultMessage: string }> = {
  joined: { id: 'flock_home_joined', defaultMessage: '{name} joined' },
  challenge_score: { id: 'flock_home_scored', defaultMessage: '{name} scored {correct}/{length}' },
  game_added: { id: 'flock_home_game_added', defaultMessage: '{name} made a challenge' },
  game_score: { id: 'flock_home_game_score', defaultMessage: '{name} scored {correct}/{length} in a challenge' },
};

/** What members did lately; rows about a quiz open it. */
export function FlockLately({ activity, onOpenGame }: { activity: FlockActivity[]; onOpenGame: (token: string) => void }) {
  const intl = useIntl();
  if (!activity.length) return null;
  return (
    <Box mb={6}>
      <Heading size="md" mb={2}>
        <FormattedMessage id="flock_home_lately" defaultMessage="Lately" />
      </Heading>
      {activity.map((event, index) => {
        const token = event.game_token;
        return (
          <Flex
            key={`${event.type}-${event.user_id}-${event.at}-${index}`}
            as={token ? 'button' : 'div'}
            w="100%"
            textAlign="left"
            justify="space-between"
            gap={3}
            py={2}
            borderBottomWidth="1px"
            borderColor="primary.100"
            cursor={token ? 'pointer' : 'default'}
            onClick={token ? () => onOpenGame(token) : undefined}
          >
            <Text fontSize="sm" color="primary.800">
              {intl.formatMessage(ACTIVITY_MESSAGES[event.type], {
                name: event.name,
                correct: event.correct ?? 0,
                length: event.length ?? 0,
              })}
            </Text>
            <Text fontSize="sm" color="gray.600" flexShrink={0}>
              {intl.formatDate(event.at, { day: 'numeric', month: 'short' })}
            </Text>
          </Flex>
        );
      })}
    </Box>
  );
}

/** One line in the Flock league table, looking like the National league's. */
export function FlockRankRow({
  rank,
  name,
  value,
  mine,
  onClick,
}: {
  rank: number;
  name: string;
  value: string;
  mine?: boolean;
  onClick?: () => void;
}) {
  const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;
  return (
    <Flex
      align="center"
      gap={3}
      px={3}
      py={2}
      mb={1.5}
      borderRadius="lg"
      borderWidth={mine ? '2px' : '1px'}
      borderColor={mine ? 'primary.400' : 'primary.100'}
      bg={mine ? 'primary.50' : 'white'}
      cursor={onClick ? 'pointer' : undefined}
      onClick={onClick}
      data-testid="flock-rank-row"
    >
      <Text w="36px" textAlign="center" fontWeight="700" color="primary.700">{medal}</Text>
      <Text flex="1" minW={0} truncate fontWeight={mine ? '800' : '600'} color="primary.800">{name}</Text>
      <Text fontWeight="800" color="primary.800" whiteSpace="pre">{value}</Text>
    </Flex>
  );
}
