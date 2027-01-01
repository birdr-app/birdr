import React, { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from '../i18n/TranslationContext';
import { getCountryDisplayName } from '../i18n/countryNames';
import { AccessibleSheetModal } from './AccessibleSheetModal';
import { timeLeftLabel } from '../utils/timeLeft';
import { colors } from '../theme';
import {
  addSharedGameToFlock,
  type FlockExtraGame,
  type SharedGame,
  type SharedGameSettings,
} from '../api/sharedGames';

const MEDIA_LABEL_KEYS: Record<string, string> = { images: 'pictures', audio: 'sounds', video: 'videos' };

/** "Netherlands · Advanced · Pictures · 10 birds" */
export function useSharedGameSummary(settings: SharedGameSettings | null | undefined): string {
  const { t, locale } = useTranslation();
  return useMemo(() => {
    if (!settings) return '';
    const mediaKey = MEDIA_LABEL_KEYS[settings.media];
    return [
      settings.country ? getCountryDisplayName(settings.country, locale) : '',
      t(settings.level),
      mediaKey ? t(mediaKey) : settings.media,
      t('shared_game_birds', { count: settings.length }),
    ]
      .filter(Boolean)
      .join(' · ');
  }, [settings, locale, t]);
}

/** "Open until Mon, Oct 26 at 1:41 PM", "Open until Anna finishes it" or "Finished". */
export function useSharedGameStatusText(isOpen: boolean, endsAt: string | null, ownerName: string): string {
  const { t, locale } = useTranslation();
  return useMemo(() => {
    if (!isOpen) return t('shared_game_finished');
    if (endsAt) {
      const when = new Date(endsAt).toLocaleString(locale, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
      return t('shared_game_open_until', { when });
    }
    return t('shared_game_open_until_owner', { name: ownerName });
  }, [isOpen, endsAt, ownerName, locale, t]);
}

/**
 * Post the game to one of your flocks' Extra games: one button for one flock,
 * a picker sheet when you are in several. Already-shared flocks are listed.
 */
export function AddToFlockCard({ game, onAdded }: { game: SharedGame; onAdded: (game: SharedGame) => void }) {
  const { t } = useTranslation();
  const [pickerVisible, setPickerVisible] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState(false);
  if (!game.is_open || !game.my_flocks?.length) return null;
  const open = game.my_flocks.filter((flock) => !flock.shared);
  const shared = game.my_flocks.filter((flock) => flock.shared);

  const add = async (slug: string) => {
    setPickerVisible(false);
    setAdding(true);
    setError(false);
    try {
      onAdded(await addSharedGameToFlock(game.token, slug));
    } catch {
      setError(true);
    } finally {
      setAdding(false);
    }
  };

  return (
    <View style={styles.card} testID="sharedGame.addToFlock">
      <Text style={styles.cardTitle}>{t('shared_game_add_to_flock_title')}</Text>
      <Text style={styles.muted}>{t('shared_game_add_to_flock_hint')}</Text>
      {open.length ? (
        <TouchableOpacity
          style={[styles.button, adding && styles.disabled]}
          disabled={adding}
          onPress={() => (open.length > 1 ? setPickerVisible(true) : void add(open[0].slug))}
          accessibilityRole="button"
        >
          {adding ? (
            <ActivityIndicator color={colors.primary[700]} />
          ) : (
            <Text style={styles.buttonText}>
              {open.length > 1
                ? `${t('shared_game_add_to_flock_title')} ▾`
                : t('shared_game_add_to_named_flock', { flock: open[0].name })}
            </Text>
          )}
        </TouchableOpacity>
      ) : null}
      {shared.length ? (
        <Text style={styles.sharedIn}>
          ✓ {t('shared_game_in_flocks', { flocks: shared.map((flock) => flock.name).join(', ') })}
        </Text>
      ) : null}
      {error ? <Text style={styles.error}>{t('shared_game_error')}</Text> : null}
      <AccessibleSheetModal
        visible={pickerVisible}
        onClose={() => setPickerVisible(false)}
        backdropStyle={styles.modalBackdrop}
        contentStyle={styles.modalContent}
      >
        <Text style={styles.modalTitle} accessibilityRole="header">{t('shared_game_choose_flock')}</Text>
        {open.map((flock) => (
          <TouchableOpacity
            key={flock.slug}
            style={styles.modalRow}
            onPress={() => void add(flock.slug)}
            accessibilityRole="button"
          >
            <Text style={styles.modalRowText}>{flock.name}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={styles.modalClose} onPress={() => setPickerVisible(false)} accessibilityRole="button">
          <Text style={styles.modalCloseText}>{t('cancel')}</Text>
        </TouchableOpacity>
      </AccessibleSheetModal>
    </View>
  );
}

/** An open challenge: tap to play it, or to see how everyone did. */
function ExtraGameRow({ game }: { game: FlockExtraGame }) {
  const { t } = useTranslation();
  const navigation = useNavigation<any>();
  const summary = useSharedGameSummary(game.game);
  const status = useSharedGameStatusText(game.is_open, game.ends_at, game.owner_name);
  const played = !!game.my_attempt?.completed;
  const players = !game.participants
    ? t('shared_game_nobody_played')
    : game.participants === 1
      ? t('flock_players_one')
      : t('flock_players', { count: game.participants });
  // A challenge without an end date says who has to finish it instead.
  const left = timeLeftLabel(game.ends_at, t) || status;
  return (
    <TouchableOpacity
      style={styles.challengeCard}
      onPress={() => navigation.navigate('SharedGameDetail', { token: game.token })}
      accessibilityRole="button"
      testID="flock.extraGame"
    >
      <View style={styles.finishedMain}>
        <Text style={styles.finishedTitle} numberOfLines={1}>
          {t('flock_home_challenge_title', { name: game.owner_name })}
        </Text>
        <Text style={styles.finishedDetails}>{summary}</Text>
        <Text style={styles.finishedDetails}>{`${players} - ${left}`}</Text>
      </View>
      {played ? (
        <>
          <Text style={styles.finishedScore}>{game.my_attempt!.correct_count}/{game.game.length}</Text>
          <Text style={styles.chevron}>›</Text>
        </>
      ) : (
        <View style={styles.playPill}>
          <Text style={styles.buttonPrimaryText}>{t('shared_game_play')}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

/** How many finished games show before "Show all". */
const FINISHED_PREVIEW = 5;

/** One compact line per finished game: title, details, and your score. */
function FinishedGameRow({ game, last }: { game: FlockExtraGame; last: boolean }) {
  const { t, locale } = useTranslation();
  const navigation = useNavigation<any>();
  const summary = useSharedGameSummary(game.game);
  const finished = game.finished_at
    ? new Date(game.finished_at).toLocaleDateString(locale, { day: 'numeric', month: 'short' })
    : '';
  const details = [
    summary,
    game.participants ? t('shared_game_players_count', { count: game.participants }) : t('shared_game_nobody_played'),
    finished,
  ]
    .filter(Boolean)
    .join(' · ');
  const played = !!game.my_attempt?.completed;
  return (
    <TouchableOpacity
      style={[styles.finishedRow, !last && styles.finishedRowDivider]}
      onPress={() => navigation.navigate('SharedGameDetail', { token: game.token })}
      accessibilityRole="button"
      testID="flock.finishedGame"
    >
      <View style={styles.finishedMain}>
        <Text style={styles.finishedTitle} numberOfLines={1}>
          {t('flock_home_challenge_title', { name: game.owner_name })}
        </Text>
        <Text style={styles.finishedDetails} numberOfLines={1}>
          {details}
        </Text>
      </View>
      {played ? (
        <Text style={styles.finishedScore}>
          {game.my_attempt!.correct_count}/{game.game.length}
        </Text>
      ) : null}
      <Text style={styles.chevron}>›</Text>
    </TouchableOpacity>
  );
}

function FinishedGames({ games, total }: { games: FlockExtraGame[]; total: number }) {
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? games : games.slice(0, FINISHED_PREVIEW);
  return (
    <View style={styles.finishedBlock}>
      <Text style={styles.finishedHeading}>{t('flock_extra_games_finished')}</Text>
      <View style={styles.finishedList}>
        {shown.map((game, index) => (
          <FinishedGameRow key={game.token} game={game} last={index === shown.length - 1} />
        ))}
      </View>
      {games.length > FINISHED_PREVIEW ? (
        <TouchableOpacity onPress={() => setShowAll(!showAll)} accessibilityRole="button" style={styles.showAll}>
          <Text style={styles.showAllText}>
            {showAll ? t('flock_extra_games_show_fewer') : t('flock_extra_games_show_all', { count: total })}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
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
  const { t } = useTranslation();
  const open = games.filter((game) => game.is_open);
  const finished = games.filter((game) => !game.is_open);
  return (
    <View testID="flock.extraGames">
      <Text style={styles.sectionTitle}>{t('flock_home_challenges')}</Text>
      {open.map((game) => <ExtraGameRow key={game.token} game={game} />)}
      <View style={styles.actions}>
        <TouchableOpacity style={[styles.action, styles.buttonPrimary]} onPress={onCreate} accessibilityRole="button" testID="flock.createChallenge">
          <Text style={styles.buttonPrimaryText}>{t('flock_home_create_challenge')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.action, showFinished && styles.actionSelected]}
          onPress={onToggleHistory}
          accessibilityRole="button"
          accessibilityState={{ selected: showFinished }}
          testID="flock.history"
        >
          <Text style={styles.buttonText}>{t('flock_home_history')}</Text>
        </TouchableOpacity>
      </View>
      {showFinished ? (
        finished.length ? (
          <FinishedGames games={finished} total={Math.max(finishedTotal ?? 0, finished.length)} />
        ) : (
          <Text style={[styles.muted, styles.noHistory]}>{t('flock_home_no_history')}</Text>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.primary[800], marginTop: 16, marginBottom: 8 },
  card: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primary[200],
    backgroundColor: '#fff',
    marginBottom: 12,
    gap: 4,
  },
  noHistory: { marginBottom: 12 },
  challengeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primary[200],
    backgroundColor: '#fff',
    marginBottom: 8,
  },
  playPill: { backgroundColor: colors.primary[500], borderRadius: 8, paddingVertical: 8, paddingHorizontal: 14 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4, marginBottom: 12 },
  action: { flex: 1, borderWidth: 1, borderColor: colors.primary[500], borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  actionSelected: { backgroundColor: colors.primary[100] },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.primary[800] },
  text: { fontSize: 14, color: colors.primary[800], lineHeight: 20 },
  muted: { fontSize: 14, color: colors.primary[600] },
  button: {
    marginTop: 8,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: colors.primary[500],
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
    minWidth: 120,
    alignItems: 'center',
  },
  buttonPrimary: { backgroundColor: colors.primary[500] },
  buttonText: { color: colors.primary[700], fontWeight: '700' },
  buttonPrimaryText: { color: '#fff' },
  disabled: { opacity: 0.5 },
  sharedIn: { fontSize: 14, color: colors.primary[700], marginTop: 6 },
  error: { fontSize: 14, color: '#b42318', marginTop: 6 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 24 },
  modalContent: { backgroundColor: '#fff', borderRadius: 12, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: colors.primary[800], marginBottom: 12 },
  modalRow: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.primary[200] },
  modalRowText: { fontSize: 16, color: colors.primary[800] },
  modalClose: { marginTop: 12, paddingVertical: 12, alignItems: 'center' },
  modalCloseText: { fontSize: 16, color: colors.primary[500], fontWeight: '600' },
  finishedBlock: { marginBottom: 12 },
  finishedHeading: { fontSize: 14, fontWeight: '700', color: colors.primary[700], marginBottom: 6 },
  finishedList: { borderWidth: 1, borderColor: colors.primary[200], borderRadius: 12, backgroundColor: '#fff', overflow: 'hidden' },
  finishedRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12 },
  finishedRowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.primary[200] },
  finishedMain: { flex: 1, minWidth: 0 },
  finishedTitle: { fontSize: 15, fontWeight: '600', color: colors.primary[800] },
  finishedDetails: { fontSize: 13, color: colors.primary[600], marginTop: 2 },
  finishedScore: { fontSize: 15, fontWeight: '700', color: colors.primary[700] },
  chevron: { fontSize: 20, color: colors.primary[400] },
  showAll: { paddingVertical: 8 },
  showAllText: { color: colors.primary[700], fontWeight: '600' },
});
