import React, { useMemo, useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { fillText, recordSrsAnswer, type CourseTexts } from '../api/course';
import { plumageLabel, type CourseQuizQuestion } from '../lib/courseQuiz';
import { CourseSoundButton } from './CourseParts';
import { AnswerGrid, MediaSlot, tabletAnswerStyle, useTabletStage } from './PlayStage';
import { colors } from '../theme';

type Props = {
  questions: CourseQuizQuestion[];
  texts: CourseTexts['texts'];
  /** The course, when its answers feed the spaced repetition; null for courses without it. */
  srsCourse: string | null;
  onDone: (score: number, total: number) => void;
  /** Tablets: the visible height to fill, so the photo, answers and Next fit on one screen. */
  stageHeight?: number;
};

/** The questions of a lesson quiz or of the practice screen, one at a time. */
export function CourseQuizView({ questions, texts, srsCourse, onDone, stageHeight }: Props) {
  const { tablet, width } = useTabletStage();
  const t = (key: string, values?: Record<string, string | number>) => fillText(texts[key], values);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const q = questions[index];
  const label = useMemo(() => (q ? plumageLabel(q.image?.plumage, texts.plumage_words) || q.plumage : ''), [q, texts]);

  if (!q) {
    return (
      <View style={styles.section}>
        <Text style={styles.body}>{t('no_questions')}</Text>
        <TouchableOpacity style={styles.primaryButton} onPress={() => onDone(0, 0)}>
          <Text style={styles.primaryButtonText}>{t('finish_lesson')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const answered = picked !== null;
  const right = picked === q.answer;
  const choose = (option: string) => {
    if (answered) return;
    setPicked(option);
    const correct = option === q.answer;
    if (correct) setScore((s) => s + 1);
    if (srsCourse) void recordSrsAnswer(srsCourse, q.key, correct);
  };
  const next = () => {
    if (index + 1 < questions.length) {
      setIndex(index + 1);
      setPicked(null);
    } else {
      onDone(score, questions.length);
    }
  };
  const result = (
    <>
      <Text style={[styles.feedback, right ? styles.feedbackRight : styles.feedbackWrong]}>
        {right ? t('right', { name: q.answer }) : t('wrong', { name: q.answer })}
      </Text>
      {!!(texts.show_plumage && label && q.mode !== 'sound') && <Text style={styles.plumage}>{t('photo_shows', { label })}</Text>}
    </>
  );
  const nextButton = (
    <TouchableOpacity style={[styles.primaryButton, tablet && styles.nextTablet]} onPress={next} testID="course.quizNext">
      <Text style={styles.primaryButtonText}>{index + 1 < questions.length ? t('next_question') : t('see_score')}</Text>
    </TouchableOpacity>
  );
  const prompt = q.mode === 'sound' ? t('which_hear') : q.mode === 'photo_sound' ? t('which_both') || t('which_see') : t('which_see');

  return (
    <View style={[styles.section, tablet && { minHeight: stageHeight }]}>
      <Text style={styles.kicker}>
        {t('question_n_of', { n: index + 1, total: questions.length })}
        {q.review ? t('review') : ''}
      </Text>
      {q.image && (
        <MediaSlot fill={tablet} style={tablet ? undefined : styles.photoFrame}>
          {(slotHeight) => (
            <Image
              key={q.image!.id}
              source={{ uri: q.image!.url }}
              style={slotHeight ? [styles.photoTablet, { height: slotHeight }] : styles.photo}
              // Tablets show the whole bird; the narrow phone frame crops to fill.
              resizeMode={tablet ? 'contain' : 'cover'}
              accessibilityLabel={t('which_see')}
            />
          )}
        </MediaSlot>
      )}
      {q.sound && (
        <View style={q.image ? styles.soundBeside : styles.soundQuestion}>
          <CourseSoundButton key={q.sound.id} uri={q.sound.url} label={t('listen')} size={q.image ? 56 : 84} testID="course.quizSound" />
          {!q.image && <Text style={styles.body}>{prompt}</Text>}
        </View>
      )}
      {q.image && <Text style={styles.question}>{prompt}</Text>}
      <AnswerGrid tablet={tablet} width={width}>
      {q.options.map((option) => {
        const isAnswer = option === q.answer;
        const isPicked = option === picked;
        return (
          <TouchableOpacity
            key={option}
            style={[styles.option, tablet && tabletAnswerStyle, answered && isAnswer && styles.optionRight, answered && isPicked && !isAnswer && styles.optionWrong]}
            onPress={() => choose(option)}
            disabled={answered}
            accessibilityRole="button"
          >
            <Text style={styles.optionText}>
              {answered && isAnswer ? '✓ ' : answered && isPicked ? '✗ ' : ''}
              {option}
            </Text>
          </TouchableOpacity>
        );
      })}
      </AnswerGrid>
      {tablet ? (
        // Its room is kept before answering, so the photo doesn't change size afterwards.
        <View style={styles.resultRow}>
          {answered && (
            <>
              <View style={styles.resultText}>
                {result}
              </View>
              {nextButton}
            </>
          )}
        </View>
      ) : (
        answered && (
          <>
            {result}
            {nextButton}
          </>
        )
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  kicker: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', color: colors.secondary[600], marginTop: 6 },
  body: { fontSize: 16, lineHeight: 23, color: colors.primary[800] },
  photoFrame: { borderRadius: 16, overflow: 'hidden', backgroundColor: colors.primary[100], aspectRatio: 4 / 3 },
  photo: { width: '100%', height: '100%' },
  photoTablet: { width: '100%', borderRadius: 16, backgroundColor: colors.primary[100] },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56 },
  resultText: { flex: 1, gap: 6 },
  nextTablet: { minWidth: 260 },
  soundQuestion: { alignItems: 'center', gap: 10, paddingVertical: 24, backgroundColor: '#fff', borderRadius: 16 },
  soundBeside: { alignItems: 'center', paddingVertical: 8 },
  question: { fontSize: 18, fontWeight: '700', color: colors.primary[800] },
  option: { backgroundColor: '#fff', borderRadius: 12, paddingVertical: 14, paddingHorizontal: 14, borderWidth: 2, borderColor: colors.primary[200] },
  optionRight: { backgroundColor: colors.success[50], borderColor: colors.success[500] },
  optionWrong: { backgroundColor: colors.error[50], borderColor: colors.error[500] },
  optionText: { fontSize: 17, fontWeight: '600', color: colors.primary[800] },
  feedback: { fontSize: 16, fontWeight: '700' },
  feedbackRight: { color: colors.success[500] },
  feedbackWrong: { color: colors.error[500] },
  plumage: { fontSize: 14, color: colors.primary[700], marginTop: -4 },
  primaryButton: { backgroundColor: colors.primary[500], borderRadius: 12, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center' },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
