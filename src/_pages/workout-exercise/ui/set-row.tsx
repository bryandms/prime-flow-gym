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
  const status = isCurrent ? 'Ahora' : 'Pendiente';

  return (
    <Pressable
      accessibilityLabel={`Serie ${position}, ${values}, ${status}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        isCurrent && styles.currentRow,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.position, isCurrent && styles.highlighted]}>{position}</Text>
      <Text style={[styles.values, isCurrent && styles.highlighted]}>{values}</Text>
      <Text style={[styles.status, isCurrent && styles.currentStatus]}>{status}</Text>
    </Pressable>
  );
}

function describeValues({ plannedReps, plannedWeight, weightUnit }: WorkoutSet) {
  const repsLabel = plannedReps === 1 ? '1 rep' : `${plannedReps} reps`;
  if (plannedWeight === null) return repsLabel;
  return `${repsLabel} × ${formatWeight(plannedWeight)} ${weightUnit}`;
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
