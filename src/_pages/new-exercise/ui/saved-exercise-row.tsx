import { Lucide } from '@react-native-vector-icons/lucide';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, fontSizes, opacities, spacing } from '@/shared/ui';

import type { SavedExercise } from '../api/list-saved-exercises';
import { TYPE_LABELS } from '../model/exercise-types';

const IN_ROUTINE = 'Ya está en la rutina';

type SavedExerciseRowProps = { exercise: SavedExercise; onPress: () => void };

export function SavedExerciseRow({ exercise, onPress }: SavedExerciseRowProps) {
  const { name, type, isInRoutine } = exercise;
  const label = `${name}, ${TYPE_LABELS[type]}`;

  return (
    <Pressable
      accessibilityLabel={isInRoutine ? `${label}, ${IN_ROUTINE}` : label}
      accessibilityRole="button"
      disabled={isInRoutine}
      onPress={onPress}
      testID="saved-exercise"
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.description}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.detail}>{TYPE_LABELS[type]}</Text>
      </View>
      {isInRoutine ? (
        <Text style={styles.detail}>{IN_ROUTINE}</Text>
      ) : (
        <Lucide color={colors.mutedText} name="chevron-right" size={20} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    minHeight: 64,
    paddingVertical: spacing.small,
    borderTopWidth: 1,
    borderTopColor: colors.raisedSurface,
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
  detail: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
  pressed: {
    opacity: opacities.pressed,
  },
});
