import { Lucide } from '@react-native-vector-icons/lucide';
import { Pressable, StyleSheet, Text } from 'react-native';

import type { WorkoutSet } from '@/entities/workout';
import { colors, fonts, fontSizes, opacities, radii, spacing } from '@/shared/ui';

import { describeValues } from '../model/describe-values';
import { findSetValues } from '../model/find-set-values';

type SetRowProps = {
  position: number;
  set: WorkoutSet;
  isCurrent: boolean;
  /** A pending set can always be opened. */
  canCorrect: boolean;
  /** With its exercise. None of its sets can be opened. */
  isSkipped: boolean;
  onPress: () => void;
};

export function SetRow({ position, set, isCurrent, canCorrect, isSkipped, onPress }: SetRowProps) {
  const values = describeValues(findSetValues(set));
  const isCompleted = set.completedAt !== null;
  const isDisabled = isSkipped || (isCompleted && !canCorrect);
  const pendingStatus = isCurrent ? 'Ahora' : 'Pendiente';
  const notDoneStatus = isSkipped ? 'Sin hacer' : pendingStatus;
  const status = isCompleted ? 'Hecha' : notDoneStatus;

  return (
    <Pressable
      accessibilityLabel={`Serie ${position}, ${values}, ${status}`}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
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
