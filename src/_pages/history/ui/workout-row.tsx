import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  PlatesBar,
  countDoneExercises,
  countSkippedExercises,
  countWorkoutSets,
  describeMinutes,
  type FinishedWorkout,
} from '@/entities/workout';
import { abbreviateWeekday, describeDay } from '@/shared/date';
import { colors, fonts, fontSizes, opacities, spacing } from '@/shared/ui';

export function WorkoutRow({ workout }: { workout: FinishedWorkout }) {
  const router = useRouter();
  const { routineName, finishedAt } = workout;
  const date = new Date(finishedAt);
  const duration = describeMinutes(workout);
  const results = describeResults(workout);

  return (
    <Pressable
      accessibilityLabel={`${routineName}, ${describeDay(date)}, ${duration}, ${results}`}
      accessibilityRole="button"
      onPress={() => router.push({ pathname: '/history/[id]', params: { id: workout.id } })}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.date}>
        <Text style={styles.day}>{date.getDate()}</Text>
        <Text style={styles.weekday}>{abbreviateWeekday(date)}</Text>
      </View>
      <View style={styles.description}>
        <View style={styles.heading}>
          <Text style={[styles.headingText, styles.name]}>{routineName}</Text>
          <Text style={styles.headingText}>{duration}</Text>
        </View>
        <PlatesBar workout={workout} size="small" />
        <Text style={styles.results}>{results}</Text>
      </View>
    </Pressable>
  );
}

function describeResults({ exercises }: FinishedWorkout) {
  const setCount = countWorkoutSets(exercises);
  const setsLabel = setCount === 1 ? '1 serie' : `${setCount} series`;
  const skippedCount = countSkippedExercises(exercises);
  const notDoneCount = exercises.length - countDoneExercises(exercises) - skippedCount;
  return [
    setsLabel,
    ...(skippedCount > 0 ? [describeSkipped(skippedCount)] : []),
    ...(notDoneCount > 0 ? [describeNotDone(notDoneCount)] : []),
  ].join(', ');
}

function describeSkipped(count: number) {
  return count === 1 ? '1 ejercicio omitido' : `${count} ejercicios omitidos`;
}

function describeNotDone(count: number) {
  return count === 1 ? '1 ejercicio sin completar' : `${count} ejercicios sin completar`;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.large,
    paddingVertical: spacing.medium,
    borderTopWidth: 1,
    borderTopColor: colors.raisedSurface,
  },
  date: {
    alignItems: 'center',
    minWidth: 44,
  },
  day: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.panelTitle,
    fontWeight: '700',
  },
  weekday: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
  description: {
    flex: 1,
    gap: spacing.extraSmall,
  },
  heading: {
    flexDirection: 'row',
    gap: spacing.small,
  },
  headingText: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
  name: {
    flex: 1,
  },
  results: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
  pressed: {
    opacity: opacities.pressed,
  },
});
