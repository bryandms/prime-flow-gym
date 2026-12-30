import { StyleSheet, View } from 'react-native';

import { Button } from '@/shared/ui';

import type { Routine } from '../api/list-routines';

type StartWorkoutProps = { routine: Routine; isStarting: boolean; onStart: () => void };

export function StartWorkout({ routine: { name }, isStarting, onStart }: StartWorkoutProps) {
  return (
    <View style={styles.row}>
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

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
});
