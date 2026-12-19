import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  COURSE_SLUG,
  currentWeek,
  fetchCourse,
  isLessonOpen,
  loadProgress,
  loadSrs,
  syncProgress,
  type Course,
  type CourseProgress,
} from '../api/course';
import { GameArtImage } from '../components/GameArtImage';
import { UnderConstruction } from '../components/UnderConstruction';
import { getMoodImage } from '../constants/birdrMoodImages';
import { useVisualStyle } from '../context/VisualStyleContext';
import { useCourseTexts } from '../hooks/useCourseTexts';
import { dueKeys } from '../lib/courseSrs';
import { useTranslation } from '../i18n/TranslationContext';
import { colors } from '../theme';

type Params = { Course: { course?: string } | undefined };
type Nav = NativeStackNavigationProp<any>;

/**
 * One course: all lessons as a path, the next one open. Any course: the texts come from the
 * backend in the course's own language. Courses with spaced repetition also offer practice, and
 * leave every lesson open; the others open a lesson when the one before is done.
 */
export function CourseScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<Params, 'Course'>>();
  const course = route.params?.course ?? COURSE_SLUG;
  const { visualStyle } = useVisualStyle();
  const { t: appT } = useTranslation();
  const { data: courseTexts, error: textsError, reload: reloadTexts, t } = useCourseTexts(course);
  const [content, setContent] = useState<Course | null>(null);
  const [progress, setProgress] = useState<CourseProgress>({ completed: {} });
  const [dueCount, setDueCount] = useState(0);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    setError(false);
    Promise.all([fetchCourse(course), loadProgress(course)])
      .then(([c, p]) => {
        setContent(c);
        setProgress(p);
      })
      .catch(() => setError(true));
    // Pull in results from other devices; the screen updates when they arrive.
    void syncProgress(course).then(setProgress);
    void loadSrs(course).then((store) => setDueCount(dueKeys(store, Date.now(), 1000).length));
  }, [course]);

  useFocusEffect(load);
  useEffect(() => {
    if (content) navigation.setOptions({ title: content.title });
  }, [content, navigation]);

  if (error || textsError) {
    return (
      <View style={styles.centered}>
        <Text style={styles.body}>{t('course_load_error') || appT('courses_load_error')}</Text>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => {
            load();
            reloadTexts();
          }}
        >
          <Text style={styles.primaryButtonText}>{t('retry') || appT('courses_retry')}</Text>
        </TouchableOpacity>
      </View>
    );
  }
  if (!content || !courseTexts) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.primary[500]} />
      </View>
    );
  }
  const srs = courseTexts.srs;
  const texts = courseTexts.texts;

  const done = content.lessons.filter((l) => progress.completed[String(l.week)]).length;
  const week = currentWeek(content.lessons, progress);
  const next = content.lessons.find((l) => l.week === week);
  const allDone = done === content.lessons.length;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <GameArtImage source={getMoodImage('success', visualStyle)} style={styles.heroImage} resizeMode="contain" />
        <View style={styles.heroText}>
          <Text style={styles.heroTitle}>{content.title}</Text>
          <Text style={styles.heroSubtitle}>{content.subtitle}</Text>
          <View style={styles.meter}>
            <View style={[styles.meterFill, { width: `${Math.max(3, (done / content.lessons.length) * 100)}%` }]} />
          </View>
          <Text style={styles.heroCount}>{t('lessons_done', { done, total: content.lessons.length })}</Text>
        </View>
      </View>
      <UnderConstruction feature={`Course ${course}`} lang={courseTexts.locale} />

      {next && !allDone && (
        <TouchableOpacity
          style={styles.nextCard}
          onPress={() => navigation.navigate('CourseLesson', { course, week: next.week })}
          testID="course.next"
        >
          <Text style={styles.nextKicker}>{done === 0 ? t('here_start') : t('next_lesson_button')}</Text>
          <Text style={styles.nextTitle}>{t('syllabus_name', { week: next.week, title: next.title })}</Text>
          <Text style={styles.nextHint}>{lessonMeta(next, t)}</Text>
          <View style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>{done === 0 ? t('start') : t('start_lesson')}</Text>
          </View>
        </TouchableOpacity>
      )}
      {allDone && (
        <View style={styles.nextCard}>
          <Text style={styles.nextTitle}>{t('course_complete')}</Text>
          <Text style={styles.nextHint}>{t('repeat_hint')}</Text>
        </View>
      )}

      {srs && (
        <TouchableOpacity
          style={styles.practiceCard}
          onPress={() => navigation.navigate('CoursePractice', { course })}
          accessibilityRole="button"
          testID="course.practice"
        >
          <View style={styles.rowText}>
            <Text style={styles.nextTitle}>{t('practice_title')}</Text>
            <Text style={styles.nextHint}>{dueCount ? t('due_count', { n: dueCount }) : t('none_due')}</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </TouchableOpacity>
      )}

      <Text style={styles.sectionTitle}>{t('all_title')}</Text>
      {!srs && <Text style={styles.sectionHint}>{t('unlock_hint')}</Text>}
      {content.lessons.map((lesson) => {
        const result = progress.completed[String(lesson.week)];
        const open = srs || isLessonOpen(lesson.week, progress);
        return (
          <TouchableOpacity
            key={lesson.week}
            style={[styles.row, lesson.week === week && !allDone && styles.rowCurrent, !open && styles.rowLocked]}
            disabled={!open}
            onPress={() => navigation.navigate('CourseLesson', { course, week: lesson.week })}
            accessibilityState={{ disabled: !open }}
            testID={`course.lesson.${lesson.week}`}
          >
            <View style={[styles.num, result && styles.numDone]}>
              <Text style={[styles.numText, result && styles.numTextDone]}>{result ? '✓' : lesson.week}</Text>
            </View>
            {lesson.image ? <Image source={{ uri: lesson.image }} style={styles.thumb} /> : <View style={[styles.thumb, styles.thumbEmpty]} />}
            <View style={styles.rowText}>
              <Text style={styles.rowTitle} numberOfLines={2}>
                {lesson.title}
              </Text>
              <Text style={styles.rowHint} numberOfLines={1}>
                {result
                  ? t('done_line', { score: result.score, total: result.total })
                  : open
                    ? lesson.subtitle
                    : t('opens_after', { n: lesson.week - 1 })}
              </Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

/** "6 birds · 10 min": what a lesson holds. */
function lessonMeta(
  lesson: { bird_count: number; minutes: number },
  t: (key: string, values?: Record<string, string | number>) => string
): string {
  const parts = [lesson.bird_count > 0 ? t('birds_count', { n: lesson.bird_count }) : '', t('minutes_short', { n: lesson.minutes })];
  return parts.filter(Boolean).join(' · ');
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.primary[50] },
  content: { padding: 16, paddingBottom: 48, gap: 10 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: colors.primary[50] },
  body: { fontSize: 16, color: colors.primary[800], textAlign: 'center' },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.secondary[700],
    borderRadius: 16,
    padding: 14,
  },
  heroImage: { width: 84, height: 84 },
  heroText: { flex: 1, minWidth: 0 },
  heroTitle: { fontSize: 22, fontWeight: '800', color: '#fff' },
  heroSubtitle: { fontSize: 14, color: colors.secondary[100], marginTop: 2 },
  meter: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.2)', marginTop: 10, overflow: 'hidden' },
  meterFill: { height: 6, backgroundColor: colors.primary[300] },
  heroCount: { fontSize: 13, color: colors.secondary[100], marginTop: 4 },
  nextCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    gap: 4,
    borderWidth: 2,
    borderColor: colors.primary[200],
  },
  nextKicker: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', color: colors.primary[500] },
  nextTitle: { fontSize: 20, fontWeight: '700', color: colors.primary[800] },
  nextHint: { fontSize: 14, color: colors.primary[700], marginBottom: 8 },
  primaryButton: { backgroundColor: colors.primary[500], borderRadius: 12, paddingVertical: 13, alignItems: 'center', paddingHorizontal: 20 },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.primary[800], marginTop: 10 },
  sectionHint: { fontSize: 14, color: colors.primary[700], marginBottom: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.primary[200],
  },
  rowCurrent: { borderColor: colors.secondary[500], borderWidth: 2 },
  rowLocked: { opacity: 0.5 },
  num: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.primary[100], alignItems: 'center', justifyContent: 'center' },
  numDone: { backgroundColor: colors.secondary[500] },
  numText: { fontSize: 14, fontWeight: '800', color: colors.primary[800] },
  numTextDone: { color: '#fff' },
  thumb: { width: 46, height: 46, borderRadius: 8 },
  thumbEmpty: { backgroundColor: colors.primary[100] },
  rowText: { flex: 1, minWidth: 0 },
  practiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 2,
    borderColor: colors.secondary[300],
  },
  chevron: { fontSize: 24, color: colors.primary[400] },
  rowTitle: { fontSize: 16, fontWeight: '600', color: colors.primary[800] },
  rowHint: { fontSize: 13, color: colors.primary[700], marginTop: 2 },
});
