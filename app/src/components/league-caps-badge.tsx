import { Flex, Text } from '@chakra-ui/react';
import { FormattedMessage, useIntl } from 'react-intl';
import { type LeagueCaps } from '../api/league';

type Props = {
  caps: LeagueCaps | null | undefined;
  /** `compact` (leaderboard rows): "🏆7 ⭐35". `full` (league pages): "🏆 7× week champ · ⭐ 35 daily wins". */
  variant?: 'compact' | 'full';
  /** Show "No caps yet" instead of nothing when both counts are zero (full variant only). */
  showEmpty?: boolean;
};

/** National League honours: week championships (🏆) and daily wins (⭐). */
export function LeagueCapsBadge({ caps, variant = 'compact', showEmpty = false }: Props) {
  const intl = useIntl();
  const champ = caps?.week_champion ?? 0;
  const wins = caps?.daily_wins ?? 0;

  if (!champ && !wins) {
    if (variant === 'full' && showEmpty) {
      return (
        <Text fontSize="sm" color="gray.500">
          <FormattedMessage id="league_caps_none" defaultMessage="No caps yet — go win a day!" />
        </Text>
      );
    }
    return null;
  }

  if (variant === 'compact') {
    return (
      <Flex as="span" display="inline-flex" gap={1.5} fontSize="xs" fontWeight="700" color="primary.700" whiteSpace="nowrap">
        {champ > 0 ? <span title={intl.formatMessage({ id: 'league_caps_champ_title', defaultMessage: 'Week championships' })}>🏆{champ}</span> : null}
        {wins > 0 ? <span title={intl.formatMessage({ id: 'league_caps_wins_title', defaultMessage: 'Daily wins' })}>⭐{wins}</span> : null}
      </Flex>
    );
  }

  return (
    <Flex gap={2} align="center" flexWrap="wrap" fontSize="sm" fontWeight="600" color="primary.800">
      {champ > 0 ? (
        <Text as="span">
          🏆{' '}
          <FormattedMessage
            id="league_caps_week_champ"
            defaultMessage="{count}× week champ"
            values={{ count: champ }}
          />
        </Text>
      ) : null}
      {champ > 0 && wins > 0 ? <Text as="span" color="gray.400">·</Text> : null}
      {wins > 0 ? (
        <Text as="span">
          ⭐{' '}
          <FormattedMessage
            id="league_caps_daily_wins"
            defaultMessage="{count, plural, one {# daily win} other {# daily wins}}"
            values={{ count: wins }}
          />
        </Text>
      ) : null}
    </Flex>
  );
}

export default LeagueCapsBadge;
