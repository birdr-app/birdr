import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { loadProgress, syncProgress } from '../api/course';
import { fetchCourseOverview, type CourseOverviewRow } from '../api/courses';
import { useGame } from '../context/GameContext';
import { useTranslation } from '../i18n/TranslationContext';
import { courseLanguage, pickCourse, regionName, shouldAskCountry } from '../lib/coursePick';
import { colors } from '../theme';
import { CountrySelect } from './CountrySelect';
import { useCachedState } from '../lib/homeCache';

/**
 * The course that fits this player's level and country, or else `fallback`. `beside` goes under
 * the course card; without a course the fallback has to include it.
 */
export function CourseCard({ countryCode, fallback, beside }: { countryCode?: string; fallback?: React.ReactNode; beside?: React.ReactNode }) {
  const navigation = useNavigation<any>();
  const { t, locale } = useTranslation();
  const { playLevel, setCountry } = useGame();
  const [rows, setRows] = useCachedState<CourseOverviewRow[] | null>('courses', null);

  useEffect(() => {
    let cancelled = false;
    fetchCourseOverview()
      .then((response) => !cancelled && setRows(response))
      .catch(() => !cancelled && setRows(rows ?? []));
    return () => {
      cancelled = true;
    };
  }, []);

  const row = pickCourse(rows ?? [], { playLevel, countryCode, locale });
  const course = row?.course;
  const [progress, setProgress] = useCachedState<{ course: string; done: number } | null>(`course:${course}`, null);

  // Read again on every visit: a lesson may just have been finished.
  useFocusEffect(
    useCallback(() => {
      if (!course) return undefined;
      let cancelled = false;
      const show = (result: { completed: Record<string, unknown> }) => {
        if (!cancelled) setProgress({ course, done: Object.keys(result.completed).length });
      };
      loadProgress(course)
        .then(show)
        .then(() => syncProgress(course))
        .then(show)
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [course])
  );

  const done = progress && progress.course === course ? progress.done : 0;
  const fresh = progress?.course === course && done === 0;
  // Nothing flashes up while it is still unknown whether there is a course.
  if (!rows) return null;
  // Without a country there is nothing to offer a course for: ask, and keep the other way in.
  if (!row && rows.length && shouldAskCountry(countryCode, locale)) {
    return (
      <>
      <View style={styles.ask} testID="home.course.ask">
        <Text style={styles.askTitle}>{t('home_course_ask')}</Text>
        <Text style={styles.askHint}>
          {t('home_course_ask_hint')}
        </Text>
        <CountrySelect
          value={null}
          onChange={(country) => {
            if (!country) return;
            setCountry(country);
          }}
          testID="home.course.country"
        />
      </View>
      {fallback}
      </>
    );
  }
  if (!row) return <>{fallback}</>;
  return (
    <>
      <TouchableOpacity
        style={styles.card}
        onPress={() => {
          navigation.navigate('Course', { course: row.course });
          // Starting goes on into the first lesson; back then shows the whole course.
          if (fresh) navigation.navigate('CourseLesson', { course: row.course, week: 1 });
        }}
        accessibilityRole="button"
        testID="home.course"
      >
        <View style={styles.body}>
          <Text style={styles.kicker}>
            {t(row.level === 'Beginners' ? 'home_course_beginners' : 'home_course_advanced')}
            {row.language === courseLanguage(locale) ? '' : ` · ${t(`home_course_in_${row.language.toLowerCase()}`)}`}
          </Text>
          <Text style={styles.title}>{regionName(row.region, locale)}</Text>
          {fresh ? (
            <Text style={styles.start}>
              {t('home_start_course', { region: regionName(row.region, locale) })}
              {row.beta ? ` · ${t('beta')}` : ''}
            </Text>
          ) : (
            <>
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${Math.min(100, (done / row.lessons) * 100)}%` }]} />
              </View>
              <Text style={styles.hint}>
                {t('home_course_progress', { done, total: row.lessons })}
                {row.beta ? ` · ${t('beta')}` : ''}
              </Text>
            </>
          )}
        </View>
        <Text style={styles.chevron}>›</Text>
      </TouchableOpacity>
      {beside}
    </>
  );
}

const styles = StyleSheet.create({
  ask: { borderWidth: 2, borderColor: colors.secondary[300], backgroundColor: '#fff', borderRadius: 16, padding: 16, gap: 8, marginBottom: 12 },
  askTitle: { fontSize: 18, fontWeight: '800', color: colors.primary[800] },
  askHint: { fontSize: 14, color: colors.primary[700] },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.secondary[700], borderRadius: 16, padding: 16, marginBottom: 12 },
  body: { flex: 1 },
  kicker: { color: colors.secondary[100], fontSize: 14, fontWeight: '700' },
  title: { color: '#fff', fontSize: 24, fontWeight: '800', marginTop: 2 },
  bar: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden', marginTop: 10, marginBottom: 2 },
  barFill: { height: 8, borderRadius: 4, backgroundColor: '#fff' },
  hint: { color: colors.secondary[100], fontSize: 14, marginTop: 4 },
  start: { color: '#fff', fontSize: 15, fontWeight: '700', marginTop: 8 },
  chevron: { color: '#fff', fontSize: 28 },
});
