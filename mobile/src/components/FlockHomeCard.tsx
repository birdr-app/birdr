import React, { useCallback, useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { getFlockChallengeDetail, type Flock, type FlockChallengeDetail } from '../api/flocks';
import { useTranslation } from '../i18n/TranslationContext';
import { getChallengeTimeRemaining } from '../utils/challengeCountdown';
import { colors } from '../theme';
import { resolveMediaUrl } from '../api/config';
import { AppIcon } from './AppIcon';
import { useCachedState } from '../lib/homeCache';

/** Your Flock, with how its league stands this week. */
export function FlockHomeCard({ flock }: { flock: Flock }) {
  const navigation = useNavigation<any>();
  const { t } = useTranslation();
  const [detail, setDetail] = useCachedState<FlockChallengeDetail | null>(`flock:${flock.slug}`, null);
  const challenge = flock.active_challenge?.status === 'active' ? flock.active_challenge : null;
  const challengeId = challenge?.id;

  useFocusEffect(
    useCallback(() => {
      if (!challengeId) return undefined;
      let cancelled = false;
      getFlockChallengeDetail(flock.slug, challengeId)
        .then((response) => !cancelled && setDetail(response))
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [flock.slug, challengeId])
  );

  const logo = resolveMediaUrl(flock.logo_url);
  const board = challenge && detail?.challenge.id === challenge.id ? detail.leaderboard : null;
  const me = board?.me;
  // "#1 · 5 players · 3 days"
  let line = t('flock_no_active_challenge');
  if (challenge) {
    const players = board?.total_participants;
    const left = getChallengeTimeRemaining(challenge.ends_at);
    let time = '';
    if (left) {
      const [unit, size] =
        left.totalSeconds >= 86400 ? (['days', 86400] as const) : left.totalSeconds >= 3600 ? (['hours', 3600] as const) : (['minutes', 60] as const);
      const count = Math.max(1, Math.round(left.totalSeconds / size));
      time = t(count === 1 ? `home_flock_${unit}_one` : `home_flock_${unit}`, { count });
    }
    line = [
      board ? (me ? `#${me.rank}` : t('home_flock_waiting')) : '',
      players === undefined ? '' : t(players === 1 ? 'home_flock_players_one' : 'home_flock_players', { count: players }),
      time,
    ].filter(Boolean).join(' · ');
  }

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={() => navigation.navigate('FlockDetail', { slug: flock.slug })}
      accessibilityRole="button"
      testID="home.flocks"
    >
      {logo ? <Image source={{ uri: logo }} style={styles.logo} /> : <AppIcon name="flock" size={56} color="#fff" />}
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>{flock.name}</Text>
        <Text style={styles.line}>{line}</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.primary[700], borderRadius: 16, padding: 16, marginBottom: 12 },
  logo: { width: 56, height: 56, borderRadius: 12, backgroundColor: '#fff' },
  body: { flex: 1 },
  name: { color: '#fff', fontSize: 20, fontWeight: '800' },
  line: { color: '#fff', fontSize: 15, marginTop: 4 },
});
