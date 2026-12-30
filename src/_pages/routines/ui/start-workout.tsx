import { StyleSheet, Text, View } from 'react-native';

import { Button, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import type { Routine } from '../api/list-routines';

type StartWorkoutProps = { routine: Routine; isStarting: boolean; onStart: () => void };

export function StartWorkout({ routine, isStarting, onStart }: StartWorkoutProps) {
  const { name, exerciseCount, setCount } = routine;

  if (setCount === 0) {
    return <Text style={styles.description}>Agrega ejercicios para entrenar.</Text>;
  }

  return (
    <View style={styles.row}>
      <Text style={[styles.description, styles.counts]}>
        {`${countExercises(exerciseCount)}, ${countSets(setCount)}`}
      </Text>
      <Button
        label="Iniciar"
        accessibilityLabel={`Iniciar ${name}`}
        isLoading={isStarting}
        variant="compactPrimary"
        onPress={onStart}
      />
    </View>
  );
}

function countExercises(count: number) {
  return count === 1 ? '1 ejercicio' : `${count} ejercicios`;
}

function countSets(count: number) {
  return count === 1 ? '1 serie' : `${count} series`;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
  },
  description: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
  counts: {
    flex: 1,
    color: colors.text,
  },
});
