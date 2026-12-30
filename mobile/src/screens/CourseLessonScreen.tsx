import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  COURSE_SLUG,
  fetchLesson,
  fillText,
  saveLessonResult,
  syncSrs,
  type CourseBird,
  type CourseLesson,
  type CourseMedia,
  type CourseTexts,
} from '../api/course';
import { boldParts, type CourseQuizQuestion } from '../lib/courseQuiz';
import { prepareCourseQuiz } from '../lib/courseQuizRun';
import { BoldText, CourseSoundButton, StepBar } from '../components/CourseParts';
import { CourseQuizView } from '../components/CourseQuizView';
import { useTabletStage } from '../components/PlayStage';
import { cardPhotoHeight } from '../lib/tabletLayout';
import { GameArtImage } from '../components/GameArtImage';
import { getMoodImage } from '../constants/birdrMoodImages';
import { useVisualStyle } from '../context/VisualStyleContext';
import { useCourseTexts } from '../hooks/useCourseTexts';
import { useReviewPrompt } from '../hooks/useReviewPrompt';
import { isGoodAccuracy } from '../game/reviewPrompt';
import { useTranslation } from '../i18n/TranslationContext';
import { colors } from '../theme';

type Params = { CourseLesson: { course?: string; week: number } };
type Texts = CourseTexts['texts'];
type T = (key: string, values?: Record<string, string | number>) => string;

function credit(media: CourseMedia | undefined, texts: Texts): string {
  if (!media) return '';
  const who = media.contributor?.replace(/<[^>]+>/g, '').trim() || texts.unknown;
  return [`${texts.photo_by} ${who}`, media.license].filter(Boolean).join(' · ');
}

/** The words of the lesson that this card shows in bold, with their meaning. */
function cardWords(bird: CourseBird, lesson: CourseLesson) {
  const bold = bird.look_for.flatMap((line) => boldParts(line).filter((p) => p.bold).map((p) => p.text.toLowerCase()));
  return lesson.words.filter((w) => {
    const term = w.term.toLowerCase();
    const stem = term.slice(0, Math.max(4, term.length - 2));
    return bold.some((b) => b.startsWith(stem));
  });
}

/** One lesson: introduction, one screen per bird, the quiz, and the done screen. Any course. */
export function CourseLessonScreen() {
  const route = useRoute<RouteProp<Params, 'CourseLesson'>>();
  const navigation = useNavigation<NativeStackNavigationProp<any>>();
  const { visualStyle } = useVisualStyle();
  const { t: appT } = useTranslation();
  const course = route.params.course ?? COURSE_SLUG;
  const week = route.params.week;
  const { data: courseTexts, error: textsError, reload: reloadTexts, t } = useCourseTexts(course);
  const [lesson, setLesson] = useState<CourseLesson | null>(null);
  const [error, setError] = useState(false);
  const [step, setStep] = useState(0);
  const [quizRun, setQuizRun] = useState(0);
  const [result, setResult] = useState<{ score: number; total: number } | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const { onViewportLayout, stageHeight } = useTabletStage();

  // A finished lesson with a good quiz score is a good moment to ask for a rating.
  useReviewPrompt(result != null && isGoodAccuracy(result.score, result.total));

  const load = useCallback(() => {
    setError(false);
    fetchLesson(course, week)
      .then(setLesson)
      .catch(() => setError(true));
  }, [course, week]);
  useEffect(load, [load]);

  useEffect(() => {
    if (lesson && courseTexts) navigation.setOptions({ title: fillText(courseTexts.texts.syllabus_name, { week: lesson.week, title: lesson.title }) });
  }, [lesson, courseTexts, navigation]);

  const go = (next: number) => {
    setStep(next);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  if (error || textsError) {
    return (
      <View style={styles.centered}>
        <Text style={styles.body}>{t('lesson_load_error') || appT('courses_load_error')}</Text>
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
  if (!lesson || !courseTexts) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.primary[500]} />
      </View>
    );
  }

  const texts = courseTexts.texts;
  const birds = lesson.birds;
  const quizStep = birds.length + 1;
  const doneStep = birds.length + 2;

  return (
    <View style={styles.container}>
      {step < doneStep && <StepBar total={birds.length + 2} current={step} label={t('step_n_of', { n: step + 1, total: birds.length + 2 })} />}
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content} onLayout={onViewportLayout}>
        {step === 0 && <Intro lesson={lesson} t={t} onStart={() => go(birds.length ? 1 : quizStep)} />}
        {step > 0 && step < quizStep && (
          <BirdCard
            key={step}
            lesson={lesson}
            bird={birds[step - 1]}
            index={step - 1}
            texts={texts}
            t={t}
            onBack={() => go(step - 1)}
            onNext={() => go(step + 1)}
          />
        )}
        {step === quizStep && (
          <QuizStep
            key={quizRun}
            stageHeight={stageHeight(16)}
            lesson={lesson}
            courseTexts={courseTexts}
            t={t}
            onDone={async (score, total) => {
              await saveLessonResult(course, lesson.week, score, total);
              if (courseTexts.srs) void syncSrs(course);
              setResult({ score, total });
              go(doneStep);
            }}
          />
        )}
        {step === doneStep && result && (
          <Done
            lesson={lesson}
            score={result.score}
            total={result.total}
            t={t}
            mood={result.total === 0 || result.score / result.total >= 0.6 ? 'success' : 'failed'}
            visualStyle={visualStyle}
            onBack={() => navigation.goBack()}
            onRetry={() => {
              setQuizRun((n) => n + 1);
              go(quizStep);
            }}
          />
        )}
      </ScrollView>
    </View>
  );
}

/** Builds the questions (mixing in the birds to repeat, for courses with spaced repetition), then asks them. */
function QuizStep({
  lesson,
  courseTexts,
  t,
  onDone,
  stageHeight,
}: {
  stageHeight?: number;
  lesson: CourseLesson;
  courseTexts: CourseTexts;
  t: T;
  onDone: (score: number, total: number) => void;
}) {
  const [questions, setQuestions] = useState<CourseQuizQuestion[] | null>(null);
  useEffect(() => {
    let alive = true;
    prepareCourseQuiz(lesson, { srs: courseTexts.srs }).then((q) => alive && setQuestions(q ?? []));
    return () => {
      alive = false;
    };
  }, [lesson, courseTexts.srs]);
  if (!questions) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.primary[500]} />
        <Text style={styles.body}>{t('loading')}</Text>
      </View>
    );
  }
  return <CourseQuizView questions={questions} texts={courseTexts.texts} srsCourse={courseTexts.srs ? lesson.course : null} onDone={onDone} stageHeight={stageHeight} />;
}

function Intro({ lesson, t, onStart }: { lesson: CourseLesson; t: T; onStart: () => void }) {
  const paragraphs = lesson.intro.split(/\n\n+/);
  return (
    <View style={styles.section}>
      <Text style={styles.kicker}>{t('kicker', { week: lesson.week, minutes: lesson.minutes })}</Text>
      <Text style={styles.title}>{lesson.title}</Text>
      {!!lesson.subtitle && <Text style={styles.subtitle}>{lesson.subtitle}</Text>}
      {paragraphs.map((p, i) => (
        <BoldText key={i} text={p} style={styles.body} />
      ))}
      {lesson.birds.length > 0 && (
        <>
          <Text style={styles.kicker}>{t('today', { n: lesson.birds.length })}</Text>
          <View style={styles.thumbs}>
            {lesson.birds.map((b, i) =>
              b.images[0] ? (
                <Image key={i} source={{ uri: b.images[0].url }} style={styles.thumb} accessibilityLabel={b.name} />
              ) : null
            )}
          </View>
        </>
      )}
      <TouchableOpacity style={styles.primaryButton} onPress={onStart} testID="course.start">
        <Text style={styles.primaryButtonText}>{lesson.birds.length ? t('start_birds') : t('quiz_start')}</Text>
      </TouchableOpacity>
    </View>
  );
}

function BirdCard({
  lesson,
  bird,
  index,
  texts,
  t,
  onBack,
  onNext,
}: {
  lesson: CourseLesson;
  bird: CourseBird;
  index: number;
  texts: Texts;
  t: T;
  onBack: () => void;
  onNext: () => void;
}) {
  const photo = bird.images[0];
  const words = cardWords(bird, lesson);
  const compare = lesson.compare && lesson.compare.after_species_id === bird.species_id ? lesson.compare : null;
  const pair = compare
    ? compare.species_ids.map((id) => lesson.birds.find((b) => b.species_id === id)).filter((b): b is CourseBird => !!b)
    : [];
  const last = index === lesson.birds.length - 1;
  const { tablet, width, height } = useTabletStage();
  return (
    <View style={styles.section}>
      <Text style={styles.kicker}>{t('bird_n_of', { n: index + 1, total: lesson.birds.length })}</Text>
      {photo && (
        <View style={[styles.photoFrame, tablet && { aspectRatio: undefined, height: cardPhotoHeight(width, height, 4 / 3, 16) }]}>
          <Image source={{ uri: photo.url }} style={styles.photo} resizeMode={tablet ? 'contain' : 'cover'} accessibilityLabel={bird.name} />
          {!!bird.plumage && (
            <View style={styles.plumage}>
              <Text style={styles.plumageText}>{bird.plumage}</Text>
            </View>
          )}
        </View>
      )}
      {!!photo && <Text style={styles.credit}>{credit(photo, texts)}</Text>}
      <Text style={styles.name}>{bird.name}</Text>
      <Text style={styles.latin}>{bird.latin}</Text>

      <Text style={styles.kicker}>{t('look_for')}</Text>
      {bird.look_for.map((line, i) => (
        <View key={i} style={styles.lookRow}>
          <Text style={styles.lookDot}>•</Text>
          <BoldText text={line} style={styles.lookText} />
        </View>
      ))}
      {words.length > 0 && (
        <View style={styles.words}>
          {words.map((w) => (
            <Text key={w.term} style={styles.wordLine}>
              <Text style={styles.wordTerm}>{w.term}</Text> {w.explain}
            </Text>
          ))}
        </View>
      )}

      {!!bird.where_when && (
        <>
          <Text style={styles.kicker}>{t('where_when')}</Text>
          <Text style={styles.body}>{bird.where_when}</Text>
        </>
      )}

      <View style={styles.soundRow}>
        <CourseSoundButton uri={bird.sounds[0]?.url ?? null} label={t('listen_to', { name: bird.name })} testID="course.sound" />
        <Text style={styles.soundText}>
          <Text style={styles.soundLabel}>{(texts.sound_label ?? {})[bird.sound.type] ?? (texts.sound_label ?? {}).other ?? ''} </Text>
          {bird.sound.describe}
        </Text>
      </View>

      {compare && pair.length === 2 && (
        <View style={styles.compare}>
          <Text style={styles.kicker}>{compare.title}</Text>
          <View style={styles.compareRow}>
            {pair.map((b) => (
              <View key={b.species_id} style={styles.compareItem}>
                {b.images[0] && <Image source={{ uri: b.images[0].url }} style={styles.compareImage} />}
                <Text style={styles.compareName}>{b.name}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.body}>{compare.text}</Text>
        </View>
      )}
      {!!bird.note && (
        <View style={styles.note}>
          <Text style={styles.noteText}>{bird.note}</Text>
        </View>
      )}
      {!!bird.dont_confuse && (
        <View style={styles.note}>
          <Text style={styles.noteText}>
            <Text style={styles.noteLabel}>{t('dont_confuse')} </Text>
            {bird.dont_confuse}
          </Text>
        </View>
      )}

      <View style={styles.navRow}>
        <TouchableOpacity style={styles.secondaryButton} onPress={onBack}>
          <Text style={styles.secondaryButtonText}>{t('back')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.primaryButton, styles.flex]} onPress={onNext} testID="course.next">
          <Text style={styles.primaryButtonText}>{last ? t('to_quiz') : t('next_bird')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function Done({
  lesson,
  score,
  total,
  t,
  mood,
  visualStyle,
  onBack,
  onRetry,
}: {
  lesson: CourseLesson;
  score: number;
  total: number;
  t: T;
  mood: 'success' | 'failed';
  visualStyle: ReturnType<typeof useVisualStyle>['visualStyle'];
  onBack: () => void;
  onRetry: () => void;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.doneHead}>
        <GameArtImage source={getMoodImage(mood, visualStyle)} style={styles.doneImage} resizeMode="contain" />
        <View style={styles.flex}>
          <Text style={styles.score}>
            {score}/{total}
          </Text>
          <Text style={styles.title}>{t('lesson_done', { week: lesson.week })}</Text>
        </View>
      </View>
      <Text style={styles.body}>{t(total === 0 || score / total >= 0.6 ? 'good' : 'try_again', { week: lesson.week })}</Text>
      {!!lesson.outside && (
        <View style={styles.outside}>
          <Text style={styles.kicker}>{t('outside')}</Text>
          <Text style={styles.body}>{lesson.outside}</Text>
        </View>
      )}
      {!!lesson.next && <Text style={styles.body}>{lesson.next}</Text>}
      <TouchableOpacity style={styles.primaryButton} onPress={onBack} testID="course.backToCourse">
        <Text style={styles.primaryButtonText}>{t('back_to_course')}</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.secondaryButton} onPress={onRetry}>
        <Text style={styles.secondaryButtonText}>{t('again')}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.primary[50] },
  content: { padding: 16, paddingBottom: 48 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: colors.primary[50] },
  section: { gap: 10 },
  flex: { flex: 1 },
  kicker: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', color: colors.secondary[600], marginTop: 6 },
  title: { fontSize: 26, fontWeight: '800', color: colors.primary[800] },
  subtitle: { fontSize: 15, color: colors.primary[700] },
  body: { fontSize: 16, lineHeight: 23, color: colors.primary[800] },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  thumb: { width: 56, height: 56, borderRadius: 8 },
  photoFrame: { borderRadius: 16, overflow: 'hidden', backgroundColor: colors.primary[100], aspectRatio: 4 / 3 },
  photo: { width: '100%', height: '100%' },
  plumage: { position: 'absolute', left: 10, bottom: 10, backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  plumageText: { fontSize: 13, fontWeight: '700', color: colors.primary[800] },
  credit: { fontSize: 11, color: colors.primary[700], marginTop: -6 },
  name: { fontSize: 24, fontWeight: '700', color: colors.primary[800] },
  latin: { fontSize: 15, fontStyle: 'italic', color: colors.primary[700], marginTop: -8 },
  lookRow: { flexDirection: 'row', gap: 8 },
  lookDot: { fontSize: 16, color: colors.secondary[500], lineHeight: 23 },
  lookText: { flex: 1, fontSize: 16, lineHeight: 23, color: colors.primary[800] },
  words: { backgroundColor: colors.secondary[50], borderRadius: 12, padding: 10, gap: 4 },
  wordLine: { fontSize: 14, color: colors.primary[800] },
  wordTerm: { fontWeight: '700', color: colors.secondary[600] },
  soundRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 12, padding: 10, borderWidth: 1, borderColor: colors.primary[200] },
  soundText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.primary[800] },
  soundLabel: { fontWeight: '700' },
  compare: { backgroundColor: '#fff', borderRadius: 12, padding: 12, gap: 8, borderWidth: 2, borderColor: colors.secondary[300] },
  compareRow: { flexDirection: 'row', gap: 8 },
  compareItem: { flex: 1, gap: 4 },
  compareImage: { width: '100%', aspectRatio: 1, borderRadius: 10 },
  compareName: { fontSize: 14, fontWeight: '700', color: colors.primary[800] },
  note: { backgroundColor: colors.primary[100], borderRadius: 12, padding: 10 },
  noteText: { fontSize: 14, lineHeight: 20, color: colors.primary[800] },
  noteLabel: { fontWeight: '700' },
  navRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  primaryButton: { backgroundColor: colors.primary[500], borderRadius: 12, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center' },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  secondaryButton: { borderRadius: 12, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center', borderWidth: 2, borderColor: colors.primary[300] },
  secondaryButtonText: { color: colors.primary[700], fontSize: 16, fontWeight: '700' },
  question: { fontSize: 18, fontWeight: '700', color: colors.primary[800] },
  soundQuestion: { alignItems: 'center', gap: 10, paddingVertical: 24, backgroundColor: '#fff', borderRadius: 16 },
  option: { backgroundColor: '#fff', borderRadius: 12, paddingVertical: 14, paddingHorizontal: 14, borderWidth: 2, borderColor: colors.primary[200] },
  optionRight: { backgroundColor: colors.success[50], borderColor: colors.success[500] },
  optionWrong: { backgroundColor: colors.error[50], borderColor: colors.error[500] },
  optionText: { fontSize: 17, fontWeight: '600', color: colors.primary[800] },
  feedback: { fontSize: 16, fontWeight: '700' },
  feedbackRight: { color: colors.success[500] },
  feedbackWrong: { color: colors.error[500] },
  doneHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  doneImage: { width: 110, height: 110 },
  score: { fontSize: 40, fontWeight: '800', color: colors.secondary[500] },
  outside: { backgroundColor: '#fff', borderRadius: 12, padding: 12, gap: 4, borderWidth: 1, borderColor: colors.primary[200] },
});
