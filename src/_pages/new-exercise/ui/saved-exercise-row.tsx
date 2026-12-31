import { Lucide } from '@react-native-vector-icons/lucide';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, fontSizes, opacities, spacing } from '@/shared/ui';

import type { SavedExercise } from '../api/list-saved-exercises';
import { TYPE_LABELS } from '../model/exercise-types';

type SavedExerciseRowProps = { exercise: SavedExercise; onPress: () => void };

export function SavedExerciseRow({ exercise: { name, type }, onPress }: SavedExerciseRowProps) {
  return (
    <Pressable
      accessibilityLabel={`${name}, ${TYPE_LABELS[type]}`}
      accessibilityRole="button"
      onPress={onPress}
      testID="saved-exercise"
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.description}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.detail}>{TYPE_LABELS[type]}</Text>
      </View>
      <Lucide color={colors.mutedText} name="chevron-right" size={20} />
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
