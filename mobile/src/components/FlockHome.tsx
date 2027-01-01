import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import FontAwesome5 from '@expo/vector-icons/FontAwesome5';
import { useTranslation } from '../i18n/TranslationContext';
import { resolveMediaUrl } from '../api/config';
import type { FlockActivity, FlockFace } from '../api/flocks';
import { colors } from '../theme';

/** Member faces; tapping them opens the member list. */
export function FlockFaces({
  faces,
  memberCount,
  onPress,
  onInvite,
}: {
  faces: FlockFace[];
  memberCount: number;
  onPress: () => void;
  onInvite?: () => void;
}) {
  const { t } = useTranslation();
  const hidden = memberCount - faces.length;
  return (
    <View style={styles.faces}>
      <TouchableOpacity
        style={styles.facesRow}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={t('flock_member_count', { count: memberCount })}
        testID="flock.members"
      >
        {faces.map((face) => {
          const uri = resolveMediaUrl(face.avatar_url);
          return uri ? (
            <Image key={face.user_id} source={{ uri }} style={styles.face} />
          ) : (
            <View key={face.user_id} style={[styles.face, styles.faceInitial]}>
              <Text style={styles.faceInitialText}>{face.display_name.slice(0, 2)}</Text>
            </View>
          );
        })}
        {/* A server without faces yet: the member count keeps the list reachable. */}
        {!faces.length ? <Text style={styles.more}>{t('flock_member_count', { count: memberCount })}</Text> : null}
        {faces.length && hidden > 0 ? <Text style={styles.more}>+{hidden}</Text> : null}
      </TouchableOpacity>
      {onInvite ? (
        <TouchableOpacity
          style={[styles.face, styles.invite]}
          onPress={onInvite}
          accessibilityRole="button"
          accessibilityLabel={t('flock_invite_members')}
          testID="flock.invite"
        >
          <FontAwesome5 name="user-plus" size={14} color={colors.primary[700]} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const ACTIVITY_KEYS: Record<FlockActivity['type'], string> = {
  joined: 'flock_home_joined',
  challenge_score: 'flock_home_scored',
  game_added: 'flock_home_game_added',
  game_score: 'flock_home_game_score',
};

/** What members did lately; rows about a quiz open it. */
export function FlockLately({ activity, onOpenGame }: { activity: FlockActivity[]; onOpenGame: (token: string) => void }) {
  const { t, locale } = useTranslation();
  if (!activity.length) return null;
  return (
    <View testID="flock.lately">
      <Text style={styles.heading}>{t('flock_home_lately')}</Text>
      {activity.map((event, index) => {
        const text = t(ACTIVITY_KEYS[event.type], {
          name: event.name,
          correct: event.correct ?? 0,
          length: event.length ?? 0,
        });
        const when = new Date(event.at).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
        return (
          <TouchableOpacity
            key={`${event.type}-${event.user_id}-${event.at}-${index}`}
            style={styles.event}
            disabled={!event.game_token}
            onPress={() => event.game_token && onOpenGame(event.game_token)}
          >
            <Text style={styles.eventText}>{text}</Text>
            <Text style={styles.eventWhen}>{when}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/** One line in the Flock league table, looking like the National league's. */
export function FlockRankRow({
  rank,
  name,
  detail,
  value,
  mine,
  onPress,
}: {
  rank: number;
  name: string;
  detail?: string;
  value: string;
  mine?: boolean;
  onPress?: () => void;
}) {
  const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;
  return (
    <TouchableOpacity style={[styles.rankRow, mine && styles.rankRowMe]} onPress={onPress} disabled={!onPress}>
      <Text style={styles.rank}>{medal}</Text>
      <View style={styles.rankMain}>
        <Text style={[styles.rankName, mine && styles.rankNameMe]} numberOfLines={1}>{name}</Text>
        {detail ? <Text style={styles.rankDetail}>{detail}</Text> : null}
      </View>
      <Text style={styles.rankValue}>{value}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.primary[100],
    marginBottom: 6,
  },
  rankRowMe: { backgroundColor: colors.primary[50], borderColor: colors.primary[400], borderWidth: 2 },
  rank: { width: 36, fontSize: 16, fontWeight: '700', color: colors.primary[700], textAlign: 'center' },
  rankMain: { flex: 1, minWidth: 0 },
  rankName: { fontSize: 16, fontWeight: '600', color: colors.primary[800] },
  rankNameMe: { fontWeight: '800' },
  rankDetail: { fontSize: 12, color: colors.primary[500] },
  rankValue: { fontSize: 16, fontWeight: '800', color: colors.primary[800] },
  faces: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 20 },
  facesRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, flexWrap: 'wrap' },
  face: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primary[100] },
  faceInitial: { alignItems: 'center', justifyContent: 'center' },
  faceInitialText: { fontSize: 14, fontWeight: '700', color: colors.primary[800] },
  more: { fontSize: 14, color: colors.primary[700] },
  invite: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary[400],
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: { fontSize: 18, fontWeight: '700', color: colors.primary[800], marginTop: 16, marginBottom: 4 },
  event: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.primary[200],
  },
  eventText: { flex: 1, fontSize: 14, color: colors.primary[800] },
  eventWhen: { fontSize: 13, color: colors.primary[600] },
});
