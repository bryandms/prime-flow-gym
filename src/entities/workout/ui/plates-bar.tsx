import { StyleSheet, View } from 'react-native';

import { colors, radii, spacing } from '@/shared/ui';

import type { Workout } from '../api/find-workout';
import { countDoneExercises, findExerciseStatus } from '../model/exercise-progress';

/** The progress of the workout, with one plate for each exercise. */
export function PlatesBar({ workout: { exercises } }: { workout: Workout }) {
  const doneCount = countDoneExercises(exercises);

  return (
    <View
      accessible
      accessibilityLabel={`Progreso: ${doneCount} de ${exercises.length} ejercicios resueltos`}
      accessibilityRole="image"
      style={styles.plates}
    >
      <View style={styles.bar} />
      {exercises.map((exercise) => (
        <View key={exercise.id} style={[styles.plate, plateStyles[findExerciseStatus(exercise)]]} />
      ))}
    </View>
  );
}

const plateStyles = StyleSheet.create({
  pending: {
    backgroundColor: colors.raisedSurface,
  },
  inProgress: {
    borderWidth: 3,
    borderColor: colors.accent,
    backgroundColor: colors.background,
  },
  done: {
    backgroundColor: colors.text,
  },
});

const styles = StyleSheet.create({
  plates: {
    flexDirection: 'row',
    gap: spacing.small,
    paddingHorizontal: spacing.extraLarge,
  },
  bar: {
    position: 'absolute',
    top: 19,
    right: 0,
    left: 0,
    height: 6,
    borderRadius: radii.tiny,
    backgroundColor: colors.bar,
  },
  plate: {
    flex: 1,
    height: 44,
    borderRadius: radii.tiny,
  },
});
