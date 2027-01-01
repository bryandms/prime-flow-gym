import { Lucide } from '@react-native-vector-icons/lucide';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  SKIPPED_STRIPES,
  countCompletedSets,
  findExerciseStatus,
  type WorkoutExercise,
} from '@/entities/workout';
import { colors, fonts, fontSizes, opacities, radii, spacing } from '@/shared/ui';

type ExerciseRowProps = { exercise: WorkoutExercise; onPress: () => void };

export function ExerciseRow({ exercise, onPress }: ExerciseRowProps) {
  const { name } = exercise;
  const setsLabel = describeSets(exercise);
  const status = findExerciseStatus(exercise);
  const { label: statusLabel, color, icon, mark } = statusStyles[status];

  return (
    <Pressable
      accessibilityLabel={`${name}, ${setsLabel}, ${statusLabel}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        status === 'inProgress' && styles.rowInProgress,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.mark, mark]} />
      <View style={styles.description}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.sets}>{setsLabel}</Text>
      </View>
      <Text style={[styles.status, { color }]}>{statusLabel}</Text>
      <Lucide color={color} name={icon} size={20} />
    </Pressable>
  );
}

function describeSets(exercise: WorkoutExercise) {
  const setCount = exercise.sets.length;
  const setsLabel = setCount === 1 ? '1 serie' : `${setCount} series`;
  const completedCount = countCompletedSets(exercise);
  return completedCount === 0 ? setsLabel : `${completedCount} de ${setsLabel}`;
}

const statusStyles = {
  pending: {
    label: 'Pendiente',
    color: colors.mutedText,
    icon: 'chevron-right',
    mark: { backgroundColor: colors.bar },
  },
  inProgress: {
    label: 'En curso',
    color: colors.lightAccent,
    icon: 'chevron-right',
    mark: { borderWidth: 3, borderColor: colors.accent },
  },
  done: {
    label: 'Hecho',
    color: colors.text,
    icon: 'check',
    mark: { backgroundColor: colors.text },
  },
  skipped: {
    label: 'Omitido',
    color: colors.mutedText,
    icon: 'chevron-right',
    mark: SKIPPED_STRIPES,
  },
} as const;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    minHeight: 72,
    paddingVertical: spacing.small,
    paddingHorizontal: spacing.medium,
    borderTopWidth: 1,
    borderTopColor: colors.raisedSurface,
  },
  rowInProgress: {
    borderTopColor: 'transparent',
    borderRadius: radii.medium,
    backgroundColor: colors.raisedSurface,
  },
  mark: {
    width: 14,
    height: 40,
    borderRadius: radii.tiny,
  },
  description: {
    flex: 1,
  },
  name: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
  sets: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
  status: {
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    fontWeight: '700',
  },
  pressed: {
    opacity: opacities.pressed,
  },
});
