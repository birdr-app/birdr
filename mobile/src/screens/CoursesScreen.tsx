import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { fetchCourseOverview, type CourseOverviewRow } from '../api/courses';
import { CourseRequestForm } from '../components/CourseRequestForm';
import { tripStyles } from '../components/TripParts';
import { useTranslation } from '../i18n/TranslationContext';
import { colors } from '../theme';

type Nav = NativeStackNavigationProp<{ Course: { course: string } }>;

const LEVELS: { level: CourseOverviewRow['level']; headingKey: string }[] = [
  { level: 'Beginners', headingKey: 'courses_beginners' },
  { level: 'Advanced', headingKey: 'courses_advanced' },
];

/** Which countries, regions and languages have a beginners or an advanced course, and a form to ask for another. */
export function CoursesScreen() {
  const navigation = useNavigation<Nav>();
  const { t } = useTranslation();
  const [courses, setCourses] = useState<CourseOverviewRow[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    setError(false);
    fetchCourseOverview()
      .then(setCourses)
      .catch(() => setError(true));
  }, []);
  useEffect(load, [load]);

  const open = (row: CourseOverviewRow) => navigation.navigate('Course', { course: row.course });

  if (!courses) {
    return (
      <View style={tripStyles.centered}>
        {error ? (
          <>
            <Text style={tripStyles.body}>{t('courses_load_error')}</Text>
            <TouchableOpacity style={tripStyles.primaryButton} onPress={load} accessibilityRole="button">
              <Text style={tripStyles.primaryButtonText}>{t('courses_retry')}</Text>
            </TouchableOpacity>
          </>
        ) : (
          <ActivityIndicator color={colors.primary[500]} />
        )}
      </View>
    );
  }

  return (
    <ScrollView
      style={tripStyles.container}
      contentContainerStyle={tripStyles.content}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Text style={tripStyles.body}>{t('courses_intro')}</Text>
      {LEVELS.map(({ level, headingKey }) => {
        const rows = courses.filter((c) => c.level === level);
        if (!rows.length) return null;
        return (
          <View key={level} style={tripStyles.section}>
            <Text style={tripStyles.sectionTitle}>{t(headingKey)}</Text>
            {rows.map((row) => (
              <TouchableOpacity
                key={row.course}
                style={styles.course}
                onPress={() => open(row)}
                accessibilityRole="button"
                accessibilityLabel={row.title}
                testID={`courses.item.${row.course}`}
              >
                <View style={tripStyles.flex}>
                  <Text style={styles.name}>
                    {row.title}
                    {row.beta ? <Text style={styles.beta}>{`  ${t('courses_early_beta').toUpperCase()}`}</Text> : null}
                  </Text>
                  <Text style={tripStyles.small}>
                    {`${row.region} · ${row.language} · ${t('courses_lessons', { n: row.lessons })}`}
                  </Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </TouchableOpacity>
            ))}
          </View>
        );
      })}
      <CourseRequestForm />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  course: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.primary[200],
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  name: { fontSize: 17, fontWeight: '700', color: colors.primary[800] },
  beta: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6, color: colors.warning[500] },
  chevron: { fontSize: 24, color: colors.primary[400] },
});
