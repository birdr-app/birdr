import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { fetchMemberStats, type MemberStats } from '../api/memberStats';
import { useTranslation } from '../i18n/TranslationContext';
import { getChallengeCountryName } from '../i18n/countryNames';
import { leagueFlag } from '../lib/league';
import { colors } from '../theme';
import { BirdrLevelImage } from './BirdrLevelImage';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Heading; defaults to "Member stats". */
  title?: string;
  /** Whose stats to load; defaults to your own. Keep it stable while open. */
  load?: () => Promise<MemberStats>;
};

export function MemberStatsModal({ visible, onClose, title, load = fetchMemberStats }: Props) {
  const { t, locale } = useTranslation();
  const [stats, setStats] = useState<MemberStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setStats(null);
    setError(null);
    setLoading(true);
    load()
      .then((data) => {
        if (!cancelled) setStats(data);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : t('member_stats_failed'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, load, t]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => onClose()}
    >
      {/* Backdrop is a sibling layer, not a parent: a Pressable around the card swallows the
          drag gestures the stats ScrollView needs. */}
      <View style={styles.modalBackdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => onClose()}
          accessibilityLabel={t('close')}
        />
        <View style={[styles.modalContent, styles.memberStatsModal]}>
          <Text style={styles.modalTitle}>{title ?? t('member_stats')}</Text>
          {loading ? (
            <ActivityIndicator color={colors.primary[500]} style={{ marginVertical: 24 }} />
          ) : error ? (
            <Text style={styles.errorText}>{error}</Text>
          ) : stats ? (
            <ScrollView style={styles.memberStatsScroll} contentContainerStyle={styles.memberStatsScrollContent}>
              <View style={styles.statRow}>
                <Text style={styles.statLabel}>{t('member_since')}</Text>
                <Text style={styles.statValue}>
                  {new Date(stats.member_since).toLocaleDateString(locale, {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </Text>
              </View>
              <View style={styles.statRow}>
                <Text style={styles.statLabel}>{t('games_played')}</Text>
                <Text style={styles.statValue}>{stats.games_played}</Text>
              </View>
              <View style={styles.statRow}>
                <Text style={styles.statLabel}>{t('correct_answers')}</Text>
                <Text style={styles.statValue}>{stats.correct_answers}</Text>
              </View>
              <View style={styles.statRow}>
                <Text style={styles.statLabel}>{t('species_identified')}</Text>
                <Text style={styles.statValue}>{stats.species_identified}</Text>
              </View>
              {stats.best_score ? (
                <View style={styles.statRow}>
                  <Text style={styles.statLabel}>{t('best_quiz_score')}</Text>
                  <Text style={styles.statValue}>
                    {stats.best_score.score.toLocaleString()}
                    {stats.best_score.country_name
                      ? ` · ${leagueFlag(stats.best_score.country_code)} ${stats.best_score.country_name}`
                      : ''}
                  </Text>
                </View>
              ) : null}

              <Text style={styles.statsSection}>{t('country_challenge')}</Text>
              {stats.country_challenges.length === 0 ? (
                <Text style={styles.statEmpty}>{t('member_stats_no_challenge')}</Text>
              ) : (
                stats.country_challenges.map((row) => (
                  // Same card as the Country Challenge leaderboard: country, level, step, level icon.
                  <View key={row.country_code} style={styles.challengeCard}>
                    <View style={styles.challengeBody}>
                      <Text style={styles.challengeCountry} numberOfLines={1}>
                        {leagueFlag(row.country_code)}{' '}
                        {getChallengeCountryName(
                          {
                            code: row.country_code,
                            name: row.country_name,
                            parent: row.parent_code,
                            parent_name: row.parent_name,
                            kind: row.country_kind,
                          },
                          locale,
                        )}
                      </Text>
                      <Text style={styles.challengeLevel} numberOfLines={2}>
                        {row.is_champion ? '🏆 ' : ''}
                        {row.level_title}
                      </Text>
                      {row.step_label ? (
                        <Text style={styles.challengeStep}>
                          {row.step_total ? `${row.step_label} / ${row.step_total}` : row.step_label}
                        </Text>
                      ) : null}
                    </View>
                    <BirdrLevelImage
                      iconUrl={row.level_icon_url}
                      sequence={row.level_index}
                      variant="plain"
                      size={56}
                    />
                  </View>
                ))
              )}

              <Text style={styles.statsSection}>{t('survival')}</Text>
              {stats.survival.best_streak > 0 ? (
                <>
                  <View style={styles.statRow}>
                    <Text style={styles.statLabel}>{t('best_survival_streak')}</Text>
                    <Text style={styles.statValue}>
                      {stats.survival.best_streak}
                      {stats.survival.best_country_name
                        ? ` · ${leagueFlag(stats.survival.best_country_code)} ${stats.survival.best_country_name}`
                        : ''}
                    </Text>
                  </View>
                  {stats.survival.records.slice(0, 5).map((row) => (
                    <View key={row.country_code} style={styles.statRow}>
                      <Text style={styles.statLabel}>
                        {leagueFlag(row.country_code)} {row.country_name}
                      </Text>
                      <Text style={styles.statValue}>{t('survival_streak_n', { count: row.streak })}</Text>
                    </View>
                  ))}
                </>
              ) : (
                <Text style={styles.statEmpty}>{t('member_stats_no_survival')}</Text>
              )}

              <Text style={styles.statsSection}>{t('national_league')}</Text>
              {stats.national_league.memberships === 0 ? (
                <Text style={styles.statEmpty}>{t('member_stats_no_league')}</Text>
              ) : (
                <>
                  <View style={styles.statRow}>
                    <Text style={styles.statLabel}>{t('league_quizzes_played')}</Text>
                    <Text style={styles.statValue}>{stats.national_league.quizzes_played}</Text>
                  </View>
                  <View style={styles.statRow}>
                    <Text style={styles.statLabel}>{t('daily_wins')}</Text>
                    <Text style={styles.statValue}>{stats.national_league.daily_wins}</Text>
                  </View>
                  <View style={styles.statRow}>
                    <Text style={styles.statLabel}>{t('week_champions')}</Text>
                    <Text style={styles.statValue}>{stats.national_league.week_champions}</Text>
                  </View>
                  {stats.national_league.leagues.map((row) => (
                    <View key={row.country_code} style={styles.statRow}>
                      <Text style={styles.statLabel}>
                        {row.flag || leagueFlag(row.country_code)} {row.country_name}
                      </Text>
                      <Text style={styles.statValue}>
                        {[
                          row.daily_wins > 0 ? t('daily_wins_n', { count: row.daily_wins }) : '',
                          row.week_champions > 0 ? t('week_champions_n', { count: row.week_champions }) : '',
                        ]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </Text>
                    </View>
                  ))}
                </>
              )}

              <Text style={styles.statsSection}>{t('flocks')}</Text>
              <View style={styles.statRow}>
                <Text style={styles.statLabel}>{t('flocks_joined')}</Text>
                <Text style={styles.statValue}>{stats.flocks_joined}</Text>
              </View>
            </ScrollView>
          ) : null}
          <TouchableOpacity style={styles.modalClose} onPress={() => onClose()}>
            <Text style={styles.modalCloseText}>{t('close')}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
  modalContent: { backgroundColor: '#fff', borderRadius: 12, maxHeight: '70%', padding: 16 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: colors.primary[800], marginBottom: 12 },
  modalClose: { marginTop: 12, paddingVertical: 12, alignItems: 'center' },
  modalCloseText: { fontSize: 16, color: colors.primary[500], fontWeight: '600' },
  errorText: { fontSize: 14, color: colors.error[500] },
  memberStatsModal: {
    maxHeight: '85%',
  },
  memberStatsScroll: {
    maxHeight: 420,
  },
  memberStatsScrollContent: {
    paddingBottom: 8,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 6,
  },
  statLabel: {
    flex: 1,
    fontSize: 14,
    color: colors.primary[700],
  },
  statValue: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary[900],
    textAlign: 'right',
    maxWidth: '55%',
  },
  statEmpty: {
    fontSize: 13,
    color: colors.primary[500],
    marginBottom: 8,
  },
  statsSection: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.primary[800],
    marginTop: 14,
    marginBottom: 4,
  },
  challengeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primary[200],
    paddingVertical: 10,
    paddingLeft: 12,
    paddingRight: 6,
    marginBottom: 8,
  },
  challengeBody: { flex: 1, minWidth: 0 },
  challengeCountry: { fontSize: 13, color: colors.primary[700], marginBottom: 4 },
  challengeLevel: { fontSize: 16, fontWeight: '600', color: colors.primary[800] },
  challengeStep: { fontSize: 14, color: colors.primary[600], marginTop: 2 },
});
