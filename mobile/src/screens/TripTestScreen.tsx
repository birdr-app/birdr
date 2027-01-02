import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { postTripAnswers, updateTripState, type Trip, type TripAnswer } from '../api/trip';
import { Kicker, TripBackArrow, TripLoading, TripPhoto, tripStyles } from '../components/TripParts';
import { useTrip, type TripData } from '../hooks/useTrip';
import { useTranslation } from '../i18n/TranslationContext';
import { credit, type TripQuestion } from '../lib/tripQuiz';
import { buildTest, recordTest, suggestBirds, type TestMode } from '../lib/tripTest';
import { colors } from '../theme';
import type { TripRoutes } from './TripHomeScreen';

/** The server takes this many answers in one request. */
const ANSWERS_PER_POST = 60;

const TITLES: Record<TestMode, 'trip_test_type' | 'trip_test_survival' | 'trip_test_weak'> = {
  type: 'trip_test_type',
  survival: 'trip_test_survival',
  weak: 'trip_test_weak',
};

export function TripTestScreen() {
  const route = useRoute<RouteProp<TripRoutes, 'TripTest'>>();
  const country = route.params.country.toUpperCase();
  const { mode } = route.params;
  const data = useTrip(country);
  const [run, setRun] = useState(0);
  // The birds asked depend on what you know, so wait for your progress.
  if (!data.trip || !data.progress) return <TripLoading error={data.error} onRetry={data.reload} />;
  return <TestRun key={`${mode}-${run}`} trip={data.trip} mode={mode} data={data} onAgain={() => setRun(run + 1)} />;
}

function TestRun({ trip, mode, data, onAgain }: { trip: Trip; mode: TestMode; data: TripData; onAgain: () => void }) {
  const { t } = useTranslation();
  const navigation = useNavigation<NativeStackNavigationProp<TripRoutes>>();
  const scrollRef = useRef<ScrollView>(null);
  const [queue] = useState<TripQuestion[]>(() => buildTest(trip, mode, data.known, data.local.shaky));
  const [index, setIndex] = useState(0);
  /** The answered bird's code, '' for "I don't know", null while the question is open. */
  const [picked, setPicked] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [done, setDone] = useState<{ saved: boolean | null } | null>(null);
  const right = useRef<string[]>([]);
  const wrong = useRef<string[]>([]);
  const answers = useRef<TripAnswer[]>([]);

  useEffect(() => {
    navigation.setOptions({ title: t(TITLES[mode]), headerLeft: () => <TripBackArrow country={trip.country} name={trip.name} parentCountry={trip.parent} /> });
  }, [navigation, mode, trip.country, trip.name]); // eslint-disable-line react-hooks/exhaustive-deps

  const q = queue[index];
  const sp = q ? trip.species[q.code] : undefined;
  const answered = picked !== null;
  const correct = answered && picked === q?.code;

  const choose = (code: string) => {
    if (answered || !sp) return;
    setPicked(code);
    (code === q.code ? right : wrong).current.push(q.code);
    if (code) answers.current.push({ species_id: sp.species_id, answer_id: trip.species[code].species_id, media_id: q.image.id });
  };

  const finish = async () => {
    setDone({ saved: null });
    const local = await updateTripState(trip.country, (s) => recordTest(s, mode, right.current, wrong.current));
    data.setLocal(local);
    let saved = true;
    for (let i = 0; i < answers.current.length; i += ANSWERS_PER_POST) {
      const progress = await postTripAnswers(trip.country, answers.current.slice(i, i + ANSWERS_PER_POST));
      if (progress) data.setProgress(progress);
      else saved = false;
    }
    setDone({ saved });
  };

  const next = () => {
    const over = (mode === 'survival' && !correct) || index + 1 >= queue.length;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    if (over) {
      void finish();
      return;
    }
    setIndex(index + 1);
    setPicked(null);
    setQuery('');
  };

  if (!q || !sp) {
    return (
      <View style={tripStyles.centered}>
        <Text style={tripStyles.body}>{t('trip_test_nothing')}</Text>
        <TouchableOpacity style={tripStyles.primaryButton} onPress={() => navigation.goBack()} accessibilityRole="button">
          <Text style={tripStyles.primaryButtonText}>{t('trip_back')}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView ref={scrollRef} style={tripStyles.container} contentContainerStyle={tripStyles.content} keyboardShouldPersistTaps="handled">
      {done ? (
        <View style={tripStyles.section}>
          <Text style={tripStyles.title}>
            {mode === 'survival'
              ? t('trip_test_run', { count: right.current.length })
              : t('trip_test_score', { correct: right.current.length, total: queue.length })}
          </Text>
          {mode === 'survival' ? <Text style={tripStyles.small}>{t('trip_test_best', { count: data.local.survival_best ?? 0 })}</Text> : null}
          {done.saved === false ? (
            <View style={tripStyles.note}>
              <Text style={tripStyles.small}>{t('trip_not_saved')}</Text>
            </View>
          ) : null}
          {wrong.current.length ? (
            <Text style={tripStyles.body}>{t('trip_test_missed', { birds: wrong.current.map((c) => trip.species[c]?.name).join(', ') })}</Text>
          ) : null}
          <TouchableOpacity style={tripStyles.primaryButton} onPress={onAgain} accessibilityRole="button" testID="trip.test.again">
            <Text style={tripStyles.primaryButtonText}>{t('trip_quiz_again')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={tripStyles.secondaryButton} onPress={() => navigation.goBack()} accessibilityRole="button">
            <Text style={tripStyles.secondaryButtonText}>{t('trip_back')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={tripStyles.section}>
          <Kicker>
            {mode === 'survival' ? t('trip_test_run', { count: right.current.length }) : t('trip_quiz_progress', { n: index + 1, total: queue.length })}
          </Kicker>
          <TripPhoto key={q.image.id} media={q.image} alt={t('trip_which_bird')} />
          <Text style={tripStyles.credit}>{credit(q.image, t('trip_photo'))}</Text>
          <Text style={tripStyles.question}>{t('trip_which_bird')}</Text>
          {mode === 'type' && !answered ? (
            <>
              <TextInput
                style={styles.input}
                value={query}
                onChangeText={setQuery}
                placeholder={t('trip_test_type_placeholder')}
                placeholderTextColor={colors.primary[300]}
                autoCorrect={false}
                testID="trip.test.input"
              />
              {suggestBirds(trip, query).map((code) => (
                <TouchableOpacity key={code} style={tripStyles.option} onPress={() => choose(code)} accessibilityRole="button" testID={`trip.test.suggestion.${code}`}>
                  <Text style={tripStyles.optionText}>{trip.species[code].name}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity style={tripStyles.linkButton} onPress={() => choose('')} accessibilityRole="button" testID="trip.test.skip">
                <Text style={tripStyles.linkButtonText}>{t('trip_test_skip')}</Text>
              </TouchableOpacity>
            </>
          ) : null}
          {mode !== 'type'
            ? q.options.map((option, i) => (
                <TouchableOpacity
                  key={option}
                  style={[
                    tripStyles.option,
                    answered && option === q.code && tripStyles.optionRight,
                    answered && option === picked && option !== q.code && tripStyles.optionWrong,
                  ]}
                  onPress={() => choose(option)}
                  disabled={answered}
                  accessibilityRole="button"
                  testID={`trip.test.option.${i}`}
                >
                  <Text style={tripStyles.optionText}>{trip.species[option]?.name}</Text>
                </TouchableOpacity>
              ))
            : null}
          {answered ? (
            <>
              <Text style={[tripStyles.feedback, correct ? tripStyles.feedbackRight : tripStyles.feedbackWrong]} accessibilityLiveRegion="polite">
                {correct ? t('trip_test_right', { name: sp.name }) : t('trip_test_wrong', { name: sp.name })}
              </Text>
              {!correct && sp.look_for.length ? <Text style={tripStyles.small}>{sp.look_for.join(' · ').replace(/\*\*/g, '')}</Text> : null}
              <TouchableOpacity style={tripStyles.primaryButton} onPress={next} accessibilityRole="button" testID="trip.test.next">
                <Text style={tripStyles.primaryButtonText}>{t('trip_next_question')}</Text>
              </TouchableOpacity>
            </>
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  input: {
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: colors.primary[300],
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 17,
    color: colors.primary[800],
  },
});
