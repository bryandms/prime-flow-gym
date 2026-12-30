import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { WorkoutExercise } from '@/entities/workout';
import { colors, fonts, fontSizes, opacities, spacing } from '@/shared/ui';

type ExerciseRowProps = { exercise: WorkoutExercise; onPress: () => void };

export function ExerciseRow({ exercise: { name, sets }, onPress }: ExerciseRowProps) {
  const setsLabel = sets.length === 1 ? '1 serie' : `${sets.length} series`;

  return (
    <Pressable
      accessibilityLabel={`${name}, ${setsLabel}, Pendiente`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.description}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.sets}>{setsLabel}</Text>
      </View>
      <Text style={styles.status}>Pendiente</Text>
    </Pressable>
  );
}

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
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    fontWeight: '700',
  },
  pressed: {
    opacity: opacities.pressed,
  },
});
