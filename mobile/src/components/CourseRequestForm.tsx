import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { courseRequestComment, type CourseRequestLevel } from '../api/courses';
import { postFeedback } from '../api/feedback';
import { PLAYER_TOKEN_STORAGE_KEY } from '../api/player';
import { useGame } from '../context/GameContext';
import { useTranslation } from '../i18n/TranslationContext';
import { colors } from '../theme';
import { tripStyles } from './TripParts';

const LEVELS: { value: CourseRequestLevel; labelKey: string }[] = [
  { value: 'beginners', labelKey: 'courses_request_level_beginners' },
  { value: 'advanced', labelKey: 'courses_request_level_advanced' },
  { value: 'any', labelKey: 'courses_request_level_any' },
];

/** "Not your country or language?": ask for a course for another country or language. Sent as feedback. */
export function CourseRequestForm() {
  const { t, locale } = useTranslation();
  const { player } = useGame();
  const [country, setCountry] = useState('');
  const [language, setLanguage] = useState('');
  const [level, setLevel] = useState<CourseRequestLevel>('beginners');
  const [note, setNote] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  const submit = async () => {
    if (!country.trim()) return;
    setState('sending');
    try {
      const token = player?.token ?? (await AsyncStorage.getItem(PLAYER_TOKEN_STORAGE_KEY));
      const ok = await postFeedback(courseRequestComment(country, language, level, note, locale), token);
      if (ok) {
        setCountry('');
        setLanguage('');
        setNote('');
      }
      setState(ok ? 'sent' : 'error');
    } catch {
      setState('error');
    }
  };

  const disabled = !country.trim() || state === 'sending';
  return (
    <View style={[tripStyles.card, styles.card]}>
      <Text style={styles.title}>{t('courses_request_title')}</Text>
      {state === 'sent' ? (
        <Text style={tripStyles.body} testID="courses.request.thanks">
          {t('courses_request_thanks')}
        </Text>
      ) : (
        <>
          <Text style={tripStyles.small}>{t('courses_request_intro')}</Text>
          <TextInput
            style={styles.input}
            value={country}
            onChangeText={setCountry}
            placeholder={t('courses_request_country')}
            placeholderTextColor={colors.primary[400]}
            maxLength={100}
            autoCapitalize="words"
            returnKeyType="next"
            testID="courses.request.country"
          />
          <TextInput
            style={styles.input}
            value={language}
            onChangeText={setLanguage}
            placeholder={t('courses_request_language')}
            placeholderTextColor={colors.primary[400]}
            maxLength={100}
            autoCapitalize="words"
            returnKeyType="next"
            testID="courses.request.language"
          />
          <View style={styles.levels} accessibilityRole="radiogroup">
            {LEVELS.map((item) => {
              const selected = level === item.value;
              return (
                <TouchableOpacity
                  key={item.value}
                  style={[styles.level, selected && styles.levelSelected]}
                  onPress={() => setLevel(item.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  testID={`courses.request.level.${item.value}`}
                >
                  <Text style={[styles.levelText, selected && styles.levelTextSelected]}>{t(item.labelKey)}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TextInput
            style={[styles.input, styles.note]}
            value={note}
            onChangeText={setNote}
            placeholder={t('courses_request_note')}
            placeholderTextColor={colors.primary[400]}
            maxLength={1000}
            multiline
            testID="courses.request.note"
          />
          {state === 'error' ? <Text style={styles.error}>{t('courses_request_error')}</Text> : null}
          <TouchableOpacity
            style={[tripStyles.primaryButton, disabled && tripStyles.disabled]}
            onPress={submit}
            disabled={disabled}
            accessibilityRole="button"
            testID="courses.request.submit"
          >
            {state === 'sending' ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={tripStyles.primaryButtonText}>{t('courses_request_submit')}</Text>
            )}
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 12 },
  title: { fontSize: 18, fontWeight: '700', color: colors.primary[800] },
  input: {
    borderWidth: 1,
    borderColor: colors.primary[200],
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 12,
    fontSize: 15,
    color: colors.primary[800],
  },
  note: { minHeight: 80, textAlignVertical: 'top' },
  levels: { flexDirection: 'row', gap: 8 },
  level: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.primary[200],
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  levelSelected: { backgroundColor: colors.primary[500], borderColor: colors.primary[500] },
  levelText: { fontSize: 14, fontWeight: '600', color: colors.primary[700] },
  levelTextSelected: { color: '#fff' },
  error: { fontSize: 14, color: colors.error[500] },
});
