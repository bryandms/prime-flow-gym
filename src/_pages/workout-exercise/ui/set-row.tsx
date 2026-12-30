import { Lucide } from '@react-native-vector-icons/lucide';
import { Pressable, StyleSheet, Text } from 'react-native';

import type { WorkoutSet } from '@/entities/workout';
import { colors, fonts, fontSizes, opacities, radii, spacing } from '@/shared/ui';
import { formatWeight } from '@/shared/weight';

type SetRowProps = {
  position: number;
  set: WorkoutSet;
  isCurrent: boolean;
  onPress: () => void;
};

export function SetRow({ position, set, isCurrent, onPress }: SetRowProps) {
  const values = describeValues(set);
  const isCompleted = set.completedAt !== null;
  const status = isCompleted ? 'Hecha' : isCurrent ? 'Ahora' : 'Pendiente';

  return (
    <Pressable
      accessibilityLabel={`Serie ${position}, ${values}, ${status}`}
      accessibilityRole="button"
      accessibilityState={{ disabled: isCompleted }}
      disabled={isCompleted}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        isCurrent && styles.currentRow,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.position, (isCurrent || isCompleted) && styles.highlighted]}>
        {position}
      </Text>
      <Text style={[styles.values, (isCurrent || isCompleted) && styles.highlighted]}>
        {values}
      </Text>
      <Text
        style={[
          styles.status,
          isCurrent && styles.currentStatus,
          isCompleted && styles.highlighted,
        ]}
      >
        {status}
      </Text>
      {isCompleted && <Lucide color={colors.text} name="check" size={20} />}
    </Pressable>
  );
}

/** What was done in a completed set, or what is planned for the others. */
function describeValues({ plannedReps, plannedWeight, weightUnit, ...done }: WorkoutSet) {
  const isCompleted = done.completedAt !== null;
  const reps = isCompleted ? done.reps : plannedReps;
  const weight = isCompleted ? done.weight : plannedWeight;
  const repsLabel = reps === 1 ? '1 rep' : `${reps} reps`;
  return weight === null ? repsLabel : `${repsLabel} × ${formatWeight(weight)} ${weightUnit}`;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    minHeight: 52,
    paddingHorizontal: spacing.medium,
    borderRadius: radii.small,
  },
  currentRow: {
    backgroundColor: colors.raisedSurface,
  },
  position: {
    // Two digits fit, also with a larger system font.
    minWidth: 24,
    color: colors.mutedText,
    fontFamily: fonts.heading,
    fontSize: fontSizes.input,
    fontWeight: '700',
  },
  values: {
    flex: 1,
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
  highlighted: {
    color: colors.text,
  },
  status: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
  currentStatus: {
    color: colors.lightAccent,
  },
  pressed: {
    opacity: opacities.pressed,
  },
});
