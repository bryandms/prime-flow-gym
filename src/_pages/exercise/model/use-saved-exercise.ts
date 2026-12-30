import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { findExercise, type SavedExercise } from '../api/find-exercise';

export function useSavedExercise(routineExerciseId: string) {
  const database = useSQLiteContext();
  const [exercise, setExercise] = useState<SavedExercise>();

  useEffect(() => {
    findExercise(database, routineExerciseId).then(setExercise);
  }, [database, routineExerciseId]);

  return { exercise };
}
