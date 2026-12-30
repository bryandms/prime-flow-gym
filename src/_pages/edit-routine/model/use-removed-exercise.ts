import { useIsFocused, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { findRemovedExercise, type RemovedExercise } from '../api/find-removed-exercise';

/** The exercise just removed in its own screen, which sends its id when returning to this one. */
export function useRemovedExercise() {
  const database = useSQLiteContext();
  const isFocused = useIsFocused();
  const { removedExerciseId } = useLocalSearchParams<{ removedExerciseId?: string }>();
  const [removedExercise, setRemovedExercise] = useState<RemovedExercise | null>(null);

  useEffect(() => {
    if (!removedExerciseId) return;
    // Without its name there is no message, but the exercise is removed anyway.
    findRemovedExercise(database, removedExerciseId).then(setRemovedExercise, () => {});
  }, [database, removedExerciseId]);

  // Leaving the screen closes the message.
  useEffect(() => {
    if (isFocused) return () => setRemovedExercise(null);
  }, [isFocused]);

  return { removedExercise, forgetRemovedExercise: () => setRemovedExercise(null) };
}
