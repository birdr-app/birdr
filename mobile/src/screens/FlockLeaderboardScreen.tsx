import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Share,
} from 'react-native';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { useTranslation } from '../i18n/TranslationContext';
import {
  getFlock,
  getFlockChallengeLeaderboard,
  getFlockStandings,
  type FlockStandingRow,
  flockChallengeShareUrl,
  buildFlockLeaderboardShareMessage,
  type Flock,
  type FlockLeaderboard,
  type FlockLeaderboardEntry,
} from '../api/flocks';
import { colors } from '../theme';
import { getFlockImage } from '../constants/birdrFlockImages';
import { FlockRankRow } from '../components/FlockHome';
import { GameArtImage } from '../components/GameArtImage';
import { useVisualStyle } from '../context/VisualStyleContext';

export function FlockLeaderboardScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { slug, challengeId } = (route.params as { slug?: string; challengeId?: number }) ?? {};
  const { t, locale } = useTranslation();
  const { visualStyle } = useVisualStyle();
  const [flock, setFlock] = useState<Flock | null>(null);
  const [board, setBoard] = useState<FlockLeaderboard | null>(null);
  const [standings, setStandings] = useState<FlockStandingRow[] | null>(null);
  const [standingsFailed, setStandingsFailed] = useState(false);
  // Without a running week there is only the total.
  const [tab, setTab] = useState<'week' | 'total'>(challengeId ? 'week' : 'total');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!slug) return;
    setError(null);
    try {
      const [f, lb, total] = await Promise.all([
        getFlock(slug),
        challengeId ? getFlockChallengeLeaderboard(slug, challengeId) : Promise.resolve(null),
        // The week's table must not depend on the totals.
        getFlockStandings(slug).catch(() => null),
      ]);
      setFlock(f);
      setBoard(lb);
      setStandings(total?.rows ?? null);
      setStandingsFailed(!total);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t('failed_load'));
    } finally {
      setLoading(false);
    }
  }, [slug, challengeId, t]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load();
    }, [load])
  );

  const challenge =
    flock && flock.active_challenge?.id === challengeId ? flock.active_challenge : null;
  const meId = board?.me?.user_id;

  const handleShareLeaderboard = useCallback(async () => {
    if (!flock || !challenge) return;
    const shareUrl = flockChallengeShareUrl(challenge);
    if (!shareUrl) return;
    const message = buildFlockLeaderboardShareMessage(
      {
        flockName: flock.name,
        challengeTitle: challenge.title,
        shareUrl,
      },
      locale
    );
    try {
      await Share.share({ message, url: shareUrl });
    } catch {
      // cancelled
    }
  }, [flock, challenge, locale]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      <Text style={styles.title}>{t('flock_league')}</Text>
      {flock ? <Text style={styles.meta}>{flock.name}</Text> : null}
      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <View style={styles.tabs} accessibilityRole="tablist">
        {(['week', 'total'] as const).map((value) => (
          <TouchableOpacity
            key={value}
            style={[styles.tab, tab === value && styles.tabActive]}
            onPress={() => setTab(value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === value }}
            testID={`flockLeaderboard.tab.${value}`}
          >
            <Text style={[styles.tabText, tab === value && styles.tabTextActive]}>
              {t(value === 'week' ? 'flock_league_this_week' : 'flock_league_total')}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <GameArtImage source={getFlockImage('leaderboard', visualStyle)} style={styles.heroImage} resizeMode="contain" />

      {loading && !standings && !standingsFailed ? (
        <ActivityIndicator size="small" color={colors.primary[500]} />
      ) : tab === 'week' ? (
        <>
          {!board?.top.length ? (
            <Text style={styles.meta}>{t('flock_no_scores_yet')}</Text>
          ) : (
            [...board.top, ...(board.me && board.me.rank > 10 ? [board.me] : [])].map((entry) => (
              <FlockRankRow
                key={entry.user_id}
                rank={entry.rank}
                name={entry.display_name}
                value={entry.score_label}
                mine={entry.user_id === meId}
                onPress={entry.result_token ? () => (navigation as any).navigate('FlockChallengeResult', {
                  resultToken: entry.result_token,
                  flockSlug: slug,
                }) : undefined}
              />
            ))
          )}
          {board?.me && challenge?.public_token ? (
            <TouchableOpacity style={styles.shareButton} onPress={() => void handleShareLeaderboard()}>
              <Text style={styles.shareButtonText}>{t('flock_share_leaderboard')}</Text>
            </TouchableOpacity>
          ) : null}
        </>
      ) : (
        <>
          <Text style={styles.meta}>{t('flock_league_total_hint')}</Text>
          {standingsFailed ? <Text style={styles.errorText}>{t('failed_load')}</Text> : null}
          {standings && !standings.length ? <Text style={styles.meta}>{t('flock_no_scores_yet')}</Text> : null}
          {standings?.map((row) => (
            <FlockRankRow
              key={row.user_id}
              rank={row.rank}
              name={row.display_name}
              value={`🥇${row.gold}  🥈${row.silver}  🥉${row.bronze}`}
              mine={row.is_me}
            />
          ))}
          {flock?.history_path ? (
            <TouchableOpacity style={styles.linkButton} onPress={() => (navigation as any).navigate('FlockWeeklyProgress', { slug })}>
              <Text style={styles.linkButtonText}>{t('flock_home_progress')}</Text>
            </TouchableOpacity>
          ) : null}
        </>
      )}

      <TouchableOpacity
        style={styles.linkButton}
        onPress={() => (navigation as any).navigate('FlockDetail', { slug })}
      >
        <Text style={styles.linkButtonText}>{t('back_to_flock')}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  content: { padding: 24, paddingBottom: 48 },
  title: { fontSize: 22, fontWeight: '700', color: colors.primary[800], marginBottom: 4 },
  meta: { fontSize: 14, color: colors.primary[600], marginBottom: 4 },
  tabs: { flexDirection: 'row', marginVertical: 12, borderRadius: 10, backgroundColor: colors.primary[50], padding: 4 },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  tabActive: { backgroundColor: colors.primary[500] },
  tabText: { fontSize: 13, fontWeight: '600', color: colors.primary[700] },
  tabTextActive: { color: colors.primary[50] },
  shareButton: {
    alignSelf: 'center',
    marginTop: 8,
    borderWidth: 1,
    borderColor: colors.primary[300],
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  shareButtonText: { color: colors.primary[700], fontSize: 14, fontWeight: '600' },
  heroImage: { width: '100%', maxWidth: 240, height: 150, alignSelf: 'center', marginBottom: 16 },
  errorText: { color: colors.error[500], marginBottom: 12 },
  linkButton: { alignItems: 'center', marginTop: 24 },
  linkButtonText: { color: colors.primary[500], fontWeight: '600' },
});
