import { ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  PlatesBar,
  type ShownStopwatch,
  type Workout,
  type WorkoutExercise,
} from '@/entities/workout';
import { StopwatchDial } from '@/features/stopwatch';
import { colors, fonts, fontSizes, spacing } from '@/shared/ui';

import type { LastResult } from '../api/list-last-results';
import { describeLastResult, describeValues } from '../model/describe-values';
import { findSetValues } from '../model/find-set-values';

type SetStopwatchProps = {
  workout: Workout;
  exercise: WorkoutExercise;
  stopwatch: ShownStopwatch;
  lastResults: LastResult[];
};

/** The set that the stopwatch counts, in the place of the list of sets. */
export function SetStopwatch({ workout, exercise, stopwatch, lastResults }: SetStopwatchProps) {
  const { name, sets } = exercise;
  const index = sets.findIndex(({ id }) => id === stopwatch.setId);
  const previousSet = sets.at(index - 1);
  const lastResult = lastResults.find(({ setId }) => setId === stopwatch.setId);

  return (
    <ScrollView contentContainerStyle={styles.content} style={styles.scroll}>
      <PlatesBar workout={workout} />
      <View>
        <Text style={styles.position}>{`Serie ${index + 1} de ${sets.length}`}</Text>
        <Text accessibilityRole="header" style={styles.title}>
          {name}
        </Text>
      </View>
      <StopwatchDial stopwatch={stopwatch} />
      <View>
        {index > 0 && previousSet?.completedAt && (
          <Text style={styles.guide}>
            {`Serie ${index}: ${describeValues(findSetValues(previousSet))} completada`}
          </Text>
        )}
        {lastResult && (
          <Text style={styles.guide}>
            {`Última vez, serie ${index + 1}: `}
            <Text style={styles.lastResult}>{describeLastResult(lastResult)}</Text>
          </Text>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  content: {
    gap: spacing.medium,
  },
  position: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
  guide: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    textAlign: 'center',
  },
  lastResult: {
    color: colors.text,
    fontWeight: '700',
  },
});
