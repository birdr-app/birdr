import React, { useCallback, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { fetchTroubleSpots, type TroubleSpotsResponse } from '../api/practice';
import { useTranslation } from '../i18n/TranslationContext';
import { colors } from '../theme';
import { trickyRows } from '../lib/trickyRows';
import { useCachedState } from '../lib/homeCache';

/** Home card with the player's worst mix-ups; renders nothing while there is nothing to fix. */
export function TrickyBirdsCard({ countryCode, language }: { countryCode?: string; language: string }) {
  const navigation = useNavigation<any>();
  const { t } = useTranslation();
  const [data, setData] = useCachedState<TroubleSpotsResponse | null>(`tricky:${countryCode}:${language}`, null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      fetchTroubleSpots(countryCode, language)
        .then((response) => !cancelled && setData(response))
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [countryCode, language])
  );

  const { kind, rows } = trickyRows(data, language);
  if (!rows.length) return null;
  const open = () => navigation.navigate('TroubleSpots', { tab: kind });

  return (
    <View style={styles.card} testID="home.trickyBirds">
      <View>
        <Text style={styles.title} accessibilityRole="header">{t('trouble_spots')}</Text>
        <Text style={styles.hint}>{t('home_tricky_hint')}</Text>
      </View>
      {rows.map((row) => (
        <TouchableOpacity key={row.key} style={styles.row} onPress={open} accessibilityRole="button">
          <Text style={styles.rowName}>{row.name}</Text>
          <Text style={styles.hint}>
            {t(kind === 'pairs' ? 'trouble_spots_pair_wrong' : 'home_tricky_missed', { count: row.count })}
          </Text>
        </TouchableOpacity>
      ))}
      <TouchableOpacity style={styles.button} onPress={open} accessibilityRole="button" testID="home.trickyBirds.practise">
        <Text style={styles.buttonText}>{t('trouble_spots_practice_species')}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#F1F5DC', borderRadius: 16, padding: 14, gap: 10, marginBottom: 12 },
  title: { fontSize: 18, fontWeight: '700', color: colors.primary[800] },
  hint: { fontSize: 14, color: colors.primary[800], lineHeight: 20 },
  row: { backgroundColor: '#fff', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  rowName: { fontSize: 16, fontWeight: '700', color: colors.primary[800] },
  button: { backgroundColor: '#B9CC5E', borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  buttonText: { fontSize: 16, fontWeight: '700', color: colors.primary[800] },
});
