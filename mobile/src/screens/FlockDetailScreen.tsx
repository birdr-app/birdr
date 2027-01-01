import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Switch,
  TextInput,
  AppState,
} from 'react-native';
import FontAwesome5 from '@expo/vector-icons/FontAwesome5';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { useTranslation } from '../i18n/TranslationContext';
import { useGame } from '../context/GameContext';
import {
  getFlock,
  getFlockChallengeDetail,
  createFlockChallenge,
  startFlockChallenge,
  setStoredMainFlockSlug,
  updateFlockLogo,
  leaveFlock,
  setFlockNotifications,
  updateFlock,
  type Flock,
  type FlockChallengeDetail,
} from '../api/flocks';
import { resolveMediaUrl } from '../api/config';
import { FlockExtraGames } from '../components/SharedGameFlocks';
import { FlockFaces, FlockLately } from '../components/FlockHome';
import { timeLeftLabel } from '../utils/timeLeft';
import { AccessibleSheetModal } from '../components/AccessibleSheetModal';
import { getCountryDisplayName } from '../i18n/countryNames';
import { colors } from '../theme';
import { isPushPermissionGranted, requestPushPermissionAndRegister } from '../lib/notifications';

export function FlockDetailScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const slug = (route.params as { slug?: string })?.slug;
  const { t, locale } = useTranslation();
  const { loadGame, setGame } = useGame();

  const [flock, setFlock] = useState<Flock | null>(null);
  // null = untouched, so the field follows the flock's name.
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);
  const [challengeDetail, setChallengeDetail] = useState<FlockChallengeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  // null = not checked yet; re-checked when returning from the phone's Settings.
  const [phonePushAllowed, setPhonePushAllowed] = useState<boolean | null>(null);
  const [savingSetting, setSavingSetting] = useState<'notifications' | 'renew' | null>(null);

  useEffect(() => {
    const check = () => {
      void isPushPermissionGranted().then(setPhonePushAllowed);
    };
    check();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => sub.remove();
  }, []);

  const toggleNotifications = async (value: boolean) => {
    if (!slug || !flock) return;
    const previous = flock.notifications_enabled;
    setSavingSetting('notifications');
    setFlock({ ...flock, notifications_enabled: value });
    try {
      await setFlockNotifications(slug, value);
      if (value) {
        // Shows the phone's own permission prompt when possible; Settings only if it was denied before.
        await requestPushPermissionAndRegister(t('flock_notifications_settings'));
        setPhonePushAllowed(await isPushPermissionGranted());
      }
    } catch (e) {
      setFlock((f) => (f ? { ...f, notifications_enabled: previous } : f));
      Alert.alert(t('error'), e instanceof Error ? e.message : t('failed_load'));
    } finally {
      setSavingSetting(null);
    }
  };

  const toggleAutoRenew = async (value: boolean) => {
    if (!slug || !flock) return;
    setSavingSetting('renew');
    setFlock({ ...flock, auto_renew_challenges: value });
    try {
      const saved = await updateFlock(slug, { auto_renew_challenges: value });
      setFlock((f) => ({ ...f, ...saved }));
    } catch (e) {
      setFlock((f) => (f ? { ...f, auto_renew_challenges: !value } : f));
      Alert.alert(t('error'), e instanceof Error ? e.message : t('failed_load'));
    } finally {
      setSavingSetting(null);
    }
  };

  const saveName = async () => {
    const name = nameDraft?.trim();
    if (!slug || !name || name === flock?.name) return;
    setSavingName(true);
    try {
      const saved = await updateFlock(slug, { name });
      setFlock((f) => ({ ...f, ...saved }));
      setNameDraft(null);
    } catch (e) {
      Alert.alert(t('error'), e instanceof Error ? e.message : t('failed_load'));
    } finally {
      setSavingName(false);
    }
  };

  const load = useCallback(async () => {
    if (!slug) return;
    setError(null);
    try {
      const f = await getFlock(slug);
      setFlock(f);
      await setStoredMainFlockSlug(f.slug);
      if (f.active_challenge) {
        setChallengeDetail(await getFlockChallengeDetail(slug, f.active_challenge.id));
      } else {
        setChallengeDetail(null);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t('failed_load'));
      setFlock(null);
      setChallengeDetail(null);
    } finally {
      setLoading(false);
    }
  }, [slug, t]);

  useFocusEffect(
    useCallback(() => {
      if (slug) {
        setLoading(true);
        load();
      }
    }, [slug, load])
  );

  const navigateToGame = async (gameToken: string, challengeId: number) => {
    const game = await loadGame(gameToken);
    if (game) {
      setGame(game);
      (navigation as any).navigate('GamePlay', {
        flockSlug: slug,
        flockChallengeId: challengeId,
        gameToken,
      });
    }
  };

  const handleStart = async () => {
    if (!slug || !flock?.active_challenge) return;
    setActionLoading(true);
    setError(null);
    try {
      const result = await startFlockChallenge(slug, flock.active_challenge.id);
      await navigateToGame(result.game_token, flock.active_challenge.id);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t('failed_load'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateChallenge = async () => {
    if (!slug) return;
    setActionLoading(true);
    setError(null);
    try {
      await createFlockChallenge(slug);
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t('failed_load'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleContinue = async () => {
    if (!flock?.active_challenge || !challengeDetail?.in_progress_game_token) return;
    await navigateToGame(challengeDetail.in_progress_game_token, flock.active_challenge.id);
  };

  const pickLogo = useCallback(
    async (source: 'camera' | 'library') => {
      if (!slug) return;
      if (source === 'camera') {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert(t('permission_required'), t('camera_permission'));
          return;
        }
      } else {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert(t('permission_required'), t('library_permission'));
          return;
        }
      }
      setUploadingLogo(true);
      setError(null);
      try {
        const result =
          source === 'camera'
            ? await ImagePicker.launchCameraAsync({
                mediaTypes: ['images'],
                allowsEditing: true,
                aspect: [1, 1],
                quality: 0.8,
              })
            : await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsEditing: true,
                aspect: [1, 1],
                quality: 0.8,
              });
        if (result.canceled || !result.assets?.[0]?.uri) return;
        const uri = result.assets[0].uri;
        const fileName = uri.split('/').pop() || 'logo.jpg';
        const updated = await updateFlockLogo(slug, uri, fileName);
        setFlock((f) => ({ ...f, ...updated }));
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : t('failed_load'));
      } finally {
        setUploadingLogo(false);
      }
    },
    [slug, t]
  );

  const handleLogoPress = useCallback(() => {
    if (!flock?.is_admin) return;
    const buttons: {
      text: string;
      onPress?: () => void;
      style?: 'cancel' | 'destructive' | 'default';
    }[] = [
      { text: t('camera'), onPress: () => void pickLogo('camera') },
      { text: t('photo_library'), onPress: () => void pickLogo('library') },
    ];
    if (flock.logo_url) {
      buttons.push({
        text: t('flock_remove_logo'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            if (!slug) return;
            setUploadingLogo(true);
            setError(null);
            try {
              const updated = await updateFlockLogo(slug, null);
              setFlock((f) => ({ ...f, ...updated }));
            } catch (e: unknown) {
              setError(e instanceof Error ? e.message : t('failed_load'));
            } finally {
              setUploadingLogo(false);
            }
          })();
        },
      });
    }
    buttons.push({ text: t('cancel'), style: 'cancel' });
    Alert.alert(
      flock.logo_url ? t('flock_change_logo') : t('flock_add_logo'),
      undefined,
      buttons
    );
  }, [flock?.is_admin, flock?.logo_url, pickLogo, slug, t]);

  const handleLeave = useCallback(() => {
    if (!slug) return;
    Alert.alert(t('flocks_leave'), t('flocks_leave_confirm'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('flocks_leave'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setLeaving(true);
            setError(null);
            try {
              await leaveFlock(slug);
              (navigation as any).navigate('FlockList');
            } catch (e: unknown) {
              setError(e instanceof Error ? e.message : t('flocks_leave_failed'));
              setLeaving(false);
            }
          })();
        },
      },
    ]);
  }, [navigation, slug, t]);

  if (!slug) {
    return (
      <View style={styles.centered}>
        <Text style={styles.muted}>{t('flock_not_found')}</Text>
      </View>
    );
  }

  if (loading && !flock) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary[500]} />
      </View>
    );
  }

  if (!flock) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{error ?? t('flock_not_found')}</Text>
      </View>
    );
  }

  const challenge = flock.active_challenge;
  const logoUri = resolveMediaUrl(flock.logo_url);
  const go = (name: string, params?: object) => (navigation as any).navigate(name, params);
  const board = challengeDetail?.leaderboard;
  const me = board?.me ?? null;
  const attempt = challengeDetail?.my_ranked_attempt;
  const players = board?.total_participants ?? 0;
  const createChallenge = () => go('Start', {
    flockSlug: flock.slug,
    flockName: flock.name,
    flockLogo: logoUri,
    country: flock.default_country.code,
  });
  const openLeaderboard = () => go('FlockLeaderboard', { slug, challengeId: challenge?.id });

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
    >
      <View style={styles.headerRow}>
        {logoUri ? <Image source={{ uri: logoUri }} style={styles.logo} resizeMode="cover" /> : null}
        <View style={styles.headerText}>
          <Text style={styles.title}>{flock.name}</Text>
          <Text style={styles.meta}>
            {getCountryDisplayName(flock.default_country, locale)} · {t('flock_member_count', { count: flock.member_count })}
          </Text>
        </View>
        {flock.is_member ? (
          <TouchableOpacity
            style={styles.gear}
            onPress={() => setSettingsVisible(true)}
            accessibilityRole="button"
            accessibilityLabel={t('flock_home_settings')}
            testID="flock.settings"
          >
            <FontAwesome5 name="cog" size={22} color={colors.primary[700]} />
          </TouchableOpacity>
        ) : null}
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {flock.is_member ? (
        <FlockFaces
          faces={flock.faces ?? []}
          memberCount={flock.member_count}
          onPress={() => go('FlockMembers', { slug })}
          onInvite={() => go('FlockInvite', { slug })}
        />
      ) : null}

      <Text style={styles.leagueTitle}>{t('flock_league')}</Text>
      {challenge ? (
        <>
          <View style={styles.now} testID="flock.now">
            <Text style={styles.nowKicker}>{t('flock_league_quiz', { count: challenge.length })}</Text>
            {me || attempt ? (
              <TouchableOpacity
                disabled={!attempt}
                onPress={() => go('FlockChallengeResult', { resultToken: attempt!.result_token, flockSlug: slug })}
                accessibilityRole={attempt ? 'button' : 'text'}
              >
                <Text style={styles.nowScore}>
                  {me ? `#${me.rank}  ${me.correct_count}/${me.length}` : `${attempt!.correct_count}/${challenge.length}`}
                </Text>
              </TouchableOpacity>
            ) : null}
            {challenge.status === 'active' && flock.is_member && challengeDetail?.can_play_ranked ? (
              <TouchableOpacity style={styles.playButton} onPress={() => void handleStart()} disabled={actionLoading}>
                <Text style={styles.playButtonText}>{t('flock_play_challenge')}</Text>
              </TouchableOpacity>
            ) : null}
            {challenge.status === 'active' && flock.is_member && challengeDetail?.in_progress_game_token ? (
              <TouchableOpacity style={styles.playButton} onPress={() => void handleContinue()} disabled={actionLoading}>
                <Text style={styles.playButtonText}>{t('flock_continue_game')}</Text>
              </TouchableOpacity>
            ) : null}
            <Text style={styles.countdown}>
              {[
                players === 1 ? t('flock_players_one') : t('flock_players', { count: players }),
                timeLeftLabel(challenge.ends_at, t),
              ].filter(Boolean).join(' · ')}
            </Text>
            <TouchableOpacity style={styles.nowLink} onPress={openLeaderboard} accessibilityRole="button" testID="flock.leaderboard">
              <Text style={styles.nowLinkText}>{t('flock_league_full')}</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <View style={styles.now}>
          <Text style={styles.nowPlayers}>{t('flock_no_active_challenge')}</Text>
          {flock.is_admin ? (
            <TouchableOpacity style={styles.playButton} onPress={() => void handleCreateChallenge()} disabled={actionLoading}>
              <Text style={styles.playButtonText}>{t('flock_league_start')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      )}
      {!challenge ? (
        <TouchableOpacity style={styles.secondaryButton} onPress={openLeaderboard} accessibilityRole="button" testID="flock.leaderboard">
          <Text style={styles.secondaryButtonText}>{t('flock_league_full')}</Text>
        </TouchableOpacity>
      ) : null}

      {flock.is_member ? (
        <>
          <FlockExtraGames
            games={flock.extra_games ?? []}
            finishedTotal={flock.extra_games_finished_total}
            showFinished={showHistory}
            onCreate={createChallenge}
            onToggleHistory={() => setShowHistory((v) => !v)}
          />
          <FlockLately activity={flock.activity ?? []} onOpenGame={(token) => go('SharedGameDetail', { token })} />
        </>
      ) : null}

      <AccessibleSheetModal
        visible={settingsVisible}
        onClose={() => setSettingsVisible(false)}
        backdropStyle={styles.modalBackdrop}
        contentStyle={styles.modalContent}
      >
        <Text style={styles.modalTitle} accessibilityRole="header">{t('flock_home_settings')}</Text>
          {flock.is_owner ? (
            <View style={styles.nameRow}>
              <TextInput
                style={styles.nameInput}
                value={nameDraft ?? flock.name}
                onChangeText={setNameDraft}
                onSubmitEditing={() => void saveName()}
                returnKeyType="done"
                maxLength={120}
                accessibilityLabel={t('flock_name_placeholder')}
                testID="flock.name"
              />
              {nameDraft?.trim() && nameDraft.trim() !== flock.name ? (
                <TouchableOpacity onPress={() => void saveName()} disabled={savingName} accessibilityRole="button" testID="flock.name.save">
                  {savingName ? (
                    <ActivityIndicator size="small" color={colors.primary[500]} />
                  ) : (
                    <Text style={styles.linkText}>{t('save')}</Text>
                  )}
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.switchTitle}>{t('flock_notifications')}</Text>
              <Text style={styles.switchHint}>
                {flock.notifications_enabled && phonePushAllowed === false
                  ? t('flock_notifications_off_on_phone')
                  : t('flock_notifications_hint')}
              </Text>
            </View>
            <Switch
              value={!!flock.notifications_enabled && phonePushAllowed !== false}
              onValueChange={(v) => void toggleNotifications(v)}
              disabled={savingSetting === 'notifications'}
              trackColor={{ false: colors.primary[200], true: colors.primary[400] }}
              thumbColor={flock.notifications_enabled && phonePushAllowed !== false ? colors.primary[700] : '#fff'}
              ios_backgroundColor={colors.primary[200]}
              testID="flock.notifications"
            />
          </View>
          {flock.is_admin ? (
            <View style={[styles.switchRow, styles.switchRowDivider]}>
              <View style={styles.switchText}>
                <Text style={styles.switchTitle}>{t('flock_auto_renew')}</Text>
                <Text style={styles.switchHint}>{t('flock_auto_renew_hint')}</Text>
              </View>
              <Switch
                value={!!flock.auto_renew_challenges}
                onValueChange={(v) => void toggleAutoRenew(v)}
                disabled={savingSetting === 'renew'}
                trackColor={{ false: colors.primary[200], true: colors.primary[400] }}
                thumbColor={flock.auto_renew_challenges ? colors.primary[700] : '#fff'}
                ios_backgroundColor={colors.primary[200]}
                testID="flock.autoRenew"
              />
            </View>
          ) : null}
        {flock.is_admin ? (
          <TouchableOpacity onPress={handleLogoPress} disabled={uploadingLogo} style={styles.sheetRow}>
            {uploadingLogo ? (
              <ActivityIndicator size="small" color={colors.primary[500]} />
            ) : (
              <Text style={styles.linkText}>{flock.logo_url ? t('flock_change_logo') : t('flock_add_logo')}</Text>
            )}
          </TouchableOpacity>
        ) : null}
        {flock.is_member && !flock.is_owner ? (
          <TouchableOpacity style={styles.dangerButton} onPress={handleLeave} disabled={leaving}>
            {leaving ? (
              <ActivityIndicator size="small" color={colors.error[500]} />
            ) : (
              <Text style={styles.dangerButtonText}>{t('flocks_leave')}</Text>
            )}
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={styles.sheetClose} onPress={() => setSettingsVisible(false)} accessibilityRole="button">
          <Text style={styles.linkText}>{t('close')}</Text>
        </TouchableOpacity>
      </AccessibleSheetModal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  leagueTitle: { fontSize: 18, fontWeight: '700', color: colors.primary[800], marginTop: 4 },
  now: {
    marginTop: 8,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.primary[800],
    borderWidth: 2,
    borderColor: colors.primary[400],
    alignItems: 'center',
  },
  nowKicker: { fontSize: 15, fontWeight: '700', color: colors.primary[100], marginBottom: 10 },
  nowScore: { fontSize: 36, fontWeight: '800', color: '#fcd34d' },
  playButton: {
    alignSelf: 'stretch',
    backgroundColor: colors.primary[400],
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  playButtonText: { fontSize: 20, fontWeight: '800', color: colors.primary[900] },
  countdown: { fontSize: 14, fontWeight: '600', color: colors.primary[200], marginTop: 10 },
  nowPlayers: { fontSize: 13, color: colors.primary[300], marginTop: 4 },
  nowLink: { marginTop: 4, paddingVertical: 8, paddingHorizontal: 12 },
  nowLinkText: { fontSize: 14, fontWeight: '600', color: colors.primary[200], textDecorationLine: 'underline' },
  secondaryButton: {
    marginTop: 6,
    marginBottom: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primary[500],
    alignItems: 'center',
  },
  secondaryButtonText: { fontSize: 16, fontWeight: '700', color: colors.primary[700] },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  nameInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.primary[200],
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.primary[800],
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  switchRowDivider: { borderTopWidth: 1, borderTopColor: colors.primary[100] },
  switchText: { flex: 1, gap: 2 },
  switchTitle: { fontSize: 16, fontWeight: '700', color: colors.primary[800] },
  switchHint: { fontSize: 13, color: colors.primary[600] },
  container: { flex: 1, backgroundColor: '#fff' },
  content: { padding: 20, paddingBottom: 48 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  headerText: { flex: 1 },
  title: { fontSize: 24, fontWeight: '800', color: colors.primary[800] },
  meta: { fontSize: 14, color: colors.primary[600], marginTop: 2 },
  logo: { width: 64, height: 64, borderRadius: 14, backgroundColor: colors.primary[100] },
  gear: { padding: 8 },
  primaryButton: {
    backgroundColor: colors.primary[500],
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryButtonText: { color: colors.primary[50], fontSize: 16, fontWeight: '700' },
  dangerButton: {
    borderWidth: 1,
    borderColor: colors.error[500],
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 12,
    minHeight: 48,
    justifyContent: 'center',
  },
  dangerButtonText: { color: colors.error[500], fontSize: 16, fontWeight: '600' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 24 },
  modalContent: { backgroundColor: '#fff', borderRadius: 12, padding: 20 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: colors.primary[800], marginBottom: 4 },
  sheetRow: { paddingVertical: 12 },
  sheetClose: { paddingTop: 16, alignItems: 'center' },
  linkText: { color: colors.primary[500], fontSize: 15, fontWeight: '600' },
  muted: { fontSize: 14, color: colors.primary[600], marginBottom: 12 },
  errorBox: { backgroundColor: colors.error[50], padding: 12, borderRadius: 8, marginBottom: 16 },
  errorText: { fontSize: 14, color: colors.error[500] },
});
