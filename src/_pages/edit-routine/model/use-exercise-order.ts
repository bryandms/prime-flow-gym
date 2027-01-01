import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';

import type { RoutineExercise } from '../api/list-exercises';
import { moveExercise } from '../api/move-exercise';

type ExerciseOrderOptions = {
  routineId: string;
  savedExercises: RoutineExercise[];
  loadExercises: () => Promise<void>;
};

export function useExerciseOrder({
  routineId,
  savedExercises,
  loadExercises,
}: ExerciseOrderOptions) {
  const database = useSQLiteContext();
  /** What the screen shows during a drag and until it is saved, even if a download brings changes. */
  const [heldExercises, setHeldExercises] = useState<RoutineExercise[] | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const exercises = heldExercises ?? savedExercises;

  const holdOrder = useCallback(() => setHeldExercises(exercises), [exercises]);
  const releaseOrder = useCallback(() => setHeldExercises(null), []);

  const moveTo = useCallback(
    async (id: string, newIndex: number) => {
      const exercise = exercises.find((other) => other.id === id);
      if (!exercise || exercises.indexOf(exercise) === newIndex) {
        releaseOrder();
        return;
      }

      const others = exercises.filter((other) => other !== exercise);
      const above = others.slice(0, newIndex);
      setHeldExercises([...above, exercise, ...others.slice(newIndex)]);
      setIsSaving(true);
      setHasFailed(false);
      try {
        await moveExercise(database, { routineId, id, idsAbove: above.map((other) => other.id) });
        await loadExercises();
      } catch {
        setHasFailed(true);
      }
      setIsSaving(false);
      releaseOrder();
    },
    [database, exercises, loadExercises, releaseOrder, routineId],
  );

  return { exercises, isSaving, hasFailed, holdOrder, releaseOrder, moveTo };
}
