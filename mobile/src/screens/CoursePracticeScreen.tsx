import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { COURSE_SLUG, loadSrs, syncSrs } from '../api/course';
import { CourseQuizView } from '../components/CourseQuizView';
import { GameArtImage } from '../components/GameArtImage';
import { useTabletStage } from '../components/PlayStage';
import { getMoodImage } from '../constants/birdrMoodImages';
import { useVisualStyle } from '../context/VisualStyleContext';
import { useCourseTexts } from '../hooks/useCourseTexts';
import type { CourseQuizQuestion } from '../lib/courseQuiz';
import { practiceLesson, prepareCourseQuiz } from '../lib/courseQuizRun';
import { dueKeys } from '../lib/courseSrs';
import { useTranslation } from '../i18n/TranslationContext';
import { colors } from '../theme';

type Params = { CoursePractice: { course?: string } };

/** Ten questions with the birds that are due, from the learner's spaced repetition. */
export function CoursePracticeScreen() {
  const route = useRoute<RouteProp<Params, 'CoursePractice'>>();
  const navigation = useNavigation<NativeStackNavigationProp<any>>();
  const { visualStyle } = useVisualStyle();
  const { t: appT } = useTranslation();
  const { onViewportLayout, stageHeight } = useTabletStage();
  const course = route.params?.course ?? COURSE_SLUG;
  const { data: courseTexts, error, reload, t } = useCourseTexts(course);
  const [due, setDue] = useState<number | null>(null);
  const [questions, setQuestions] = useState<CourseQuizQuestion[] | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'asking' | 'none' | 'done'>('idle');
  const [result, setResult] = useState<{ score: number; total: number } | null>(null);

  useEffect(() => {
    void loadSrs(course).then((store) => setDue(dueKeys(store, Date.now(), 1000).length));
  }, [course]);

  const start = useCallback(async () => {
    setState('loading');
    setResult(null);
    const asked = await prepareCourseQuiz(practiceLesson(course), { srs: true, practice: true });
    if (!asked || !asked.length) {
      setState('none');
      return;
    }
    setQuestions(asked);
    setState('asking');
  }, [course]);

  // A signed-in learner may have birds due from another device: sync, then show the count.
  useEffect(() => {
    void syncSrs(course).then((store) => setDue(dueKeys(store, Date.now(), 1000).length));
  }, [course]);

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={styles.body}>{appT('courses_load_error')}</Text>
        <TouchableOpacity style={styles.primaryButton} onPress={reload}>
          <Text style={styles.primaryButtonText}>{appT('courses_retry')}</Text>
        </TouchableOpacity>
      </View>
    );
  }
  if (!courseTexts) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.primary[500]} />
      </View>
    );
  }
  const practice = courseTexts.practice_texts;
  navigation.setOptions({ title: t('practice_title') });
  const say = (key: string, values?: Record<string, string | number>) =>
    practice[key] ? practice[key].replace(/\{(\w+)\}/g, (m, k) => String(values?.[k] ?? m)) : t(key, values);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" onLayout={onViewportLayout}>
      {(state === 'idle' || state === 'none') && (
        <View style={styles.section}>
          <Text style={styles.title}>{t('practice_title')}</Text>
          <Text style={styles.body}>{t('practice_lead')}</Text>
          <Text style={styles.hint}>{state === 'none' || due === 0 ? t('none_due') : due ? t('due_count', { n: due }) : ''}</Text>
          <TouchableOpacity style={styles.primaryButton} onPress={start} testID="course.practiceStart">
            <Text style={styles.primaryButtonText}>{t('practice_start')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryButton} onPress={() => navigation.goBack()}>
            <Text style={styles.secondaryButtonText}>{t('practice_back')}</Text>
          </TouchableOpacity>
        </View>
      )}
      {state === 'loading' && (
        <View style={styles.centeredInline}>
          <ActivityIndicator color={colors.primary[500]} />
          <Text style={styles.body}>{t('loading')}</Text>
        </View>
      )}
      {state === 'asking' && questions && (
        <CourseQuizView
          questions={questions}
          texts={courseTexts.texts}
          srsCourse={course}
          stageHeight={stageHeight(16)}
          onDone={(score, total) => {
            void syncSrs(course).then((store) => setDue(dueKeys(store, Date.now(), 1000).length));
            setResult({ score, total });
            setState('done');
          }}
        />
      )}
      {state === 'done' && result && (
        <View style={styles.section}>
          <View style={styles.doneHead}>
            <GameArtImage
              source={getMoodImage(result.total === 0 || result.score / result.total >= 0.6 ? 'success' : 'failed', visualStyle)}
              style={styles.doneImage}
              resizeMode="contain"
            />
            <Text style={styles.score}>
              {result.score}/{result.total}
            </Text>
          </View>
          <Text style={styles.body}>{say(result.total === 0 || result.score / result.total >= 0.6 ? 'good' : 'try_again')}</Text>
          <TouchableOpacity style={styles.primaryButton} onPress={start}>
            <Text style={styles.primaryButtonText}>{say('again')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryButton} onPress={() => navigation.goBack()}>
            <Text style={styles.secondaryButtonText}>{say('next_lesson')}</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.primary[50] },
  content: { padding: 16, paddingBottom: 48 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: colors.primary[50] },
  centeredInline: { alignItems: 'center', gap: 12, padding: 24 },
  section: { gap: 12 },
  title: { fontSize: 26, fontWeight: '800', color: colors.primary[800] },
  body: { fontSize: 16, lineHeight: 23, color: colors.primary[800] },
  hint: { fontSize: 15, color: colors.primary[700] },
  primaryButton: { backgroundColor: colors.primary[500], borderRadius: 12, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center' },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  secondaryButton: { borderRadius: 12, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center', borderWidth: 2, borderColor: colors.primary[300] },
  secondaryButtonText: { color: colors.primary[700], fontSize: 16, fontWeight: '700' },
  doneHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  doneImage: { width: 110, height: 110 },
  score: { fontSize: 44, fontWeight: '800', color: colors.secondary[500] },
});
