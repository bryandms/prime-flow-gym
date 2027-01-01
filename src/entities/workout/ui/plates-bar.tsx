import { StyleSheet, View } from 'react-native';

import { colors, radii, spacing } from '@/shared/ui';

import type { Workout } from '../api/find-workout';
import {
  countDoneExercises,
  countSkippedExercises,
  findExerciseStatus,
} from '../model/exercise-progress';
import { SKIPPED_STRIPES } from './skipped-stripes';

const BAR_HEIGHT = 6;
const PLATE_HEIGHTS = { normal: 44, small: 18 };

type PlatesBarProps = { workout: Workout; size?: keyof typeof PLATE_HEIGHTS };

/** The progress of the workout, with one plate for each exercise. */
export function PlatesBar({ workout: { exercises }, size = 'normal' }: PlatesBarProps) {
  const plateHeight = PLATE_HEIGHTS[size];
  const resolvedCount = countDoneExercises(exercises) + countSkippedExercises(exercises);

  return (
    <View
      accessible
      accessibilityLabel={`Progreso: ${resolvedCount} de ${exercises.length} ejercicios resueltos`}
      accessibilityRole="image"
      style={styles.plates}
    >
      <View style={[styles.bar, { top: (plateHeight - BAR_HEIGHT) / 2 }]} />
      {exercises.map((exercise) => (
        <View
          key={exercise.id}
          style={[styles.plate, { height: plateHeight }, plateStyles[findExerciseStatus(exercise)]]}
        />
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
  skipped: SKIPPED_STRIPES,
});

const styles = StyleSheet.create({
  plates: {
    flexDirection: 'row',
    gap: spacing.small,
    paddingHorizontal: spacing.extraLarge,
  },
  bar: {
    position: 'absolute',
    right: 0,
    left: 0,
    height: BAR_HEIGHT,
    borderRadius: radii.tiny,
    backgroundColor: colors.bar,
  },
  plate: {
    flex: 1,
    borderRadius: radii.tiny,
  },
});
