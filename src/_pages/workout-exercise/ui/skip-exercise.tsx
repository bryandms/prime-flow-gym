import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { WorkoutExercise } from '@/entities/workout';
import { Button } from '@/shared/ui';

import { SkipPanel } from './skip-panel';

type SkipExerciseProps = {
  exercise: WorkoutExercise;
  pressButton: (action: () => void) => void;
  onSkipped: () => void;
};

export function SkipExercise({ exercise, pressButton, onSkipped }: SkipExerciseProps) {
  const [isPanelOpen, setIsPanelOpen] = useState(false);

  return (
    <View style={styles.actions}>
      <Button
        label="Omitir"
        variant="compactSecondary"
        onPress={() => pressButton(() => setIsPanelOpen(true))}
      />
      {isPanelOpen && (
        <SkipPanel
          exercise={exercise}
          onSkipped={onSkipped}
          onCancel={() => setIsPanelOpen(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
  },
});
