import { openURL } from 'expo-linking';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { WorkoutExercise } from '@/entities/workout';
import { Button, ErrorMessage, spacing } from '@/shared/ui';

import { ShowTechnique } from './show-technique';
import { SkipExercise } from './skip-exercise';

type ExerciseActionsProps = {
  exercise: WorkoutExercise;
  canSkip: boolean;
  pressButton: (action: () => void) => void;
  onSkipped: () => void;
};

/** What can be done with the whole exercise, under its name. */
export function ExerciseActions({
  exercise,
  canSkip,
  pressButton,
  onSkipped,
}: ExerciseActionsProps) {
  const [hasVideoFailed, setHasVideoFailed] = useState(false);

  /** In another app, such as YouTube or the browser. */
  async function openVideo(videoUrl: string) {
    setHasVideoFailed(false);
    await openURL(videoUrl).catch(() => setHasVideoFailed(true));
  }

  return (
    <View style={styles.content}>
      {hasVideoFailed && <ErrorMessage message="No se pudo abrir el video. Inténtalo de nuevo." />}
      <View style={styles.buttons}>
        <ShowTechnique exercise={exercise} pressButton={pressButton} />
        <Button
          label="Video"
          icon="play"
          variant="compactSecondary"
          onPress={() => pressButton(() => openVideo(exercise.videoUrl ?? ''))}
        />
        {canSkip && (
          <SkipExercise exercise={exercise} pressButton={pressButton} onSkipped={onSkipped} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.small,
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.small,
  },
});
