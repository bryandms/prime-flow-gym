import { StyleSheet, Text, View } from 'react-native';

import { Button, ErrorMessage, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import type { Routine } from '../api/list-routines';

type StartWorkoutProps = {
  routine: Routine;
  /** False while another workout is in progress. */
  canStart: boolean;
  isStarting: boolean;
  hasFailed: boolean;
  onStart: () => void;
};

export function StartWorkout({
  routine,
  canStart,
  isStarting,
  hasFailed,
  onStart,
}: StartWorkoutProps) {
  const { name, exerciseCount, setCount } = routine;

  if (setCount === 0) {
    return <Text style={styles.description}>Agrega ejercicios para entrenar.</Text>;
  }

  return (
    <>
      {hasFailed && (
        <ErrorMessage message="No se pudo iniciar el entrenamiento. Inténtalo de nuevo." />
      )}
      <View style={styles.row}>
        <Text style={[styles.description, styles.counts]}>
          {`${countExercises(exerciseCount)}, ${countSets(setCount)}`}
        </Text>
        {canStart && (
          <Button
            label="Iniciar"
            accessibilityLabel={`Iniciar ${name}`}
            isLoading={isStarting}
            variant="compactPrimary"
            onPress={onStart}
          />
        )}
      </View>
    </>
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
