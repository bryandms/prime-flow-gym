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
  /** What the screen shows instead of the saved order, until the new one is saved. */
  const [newOrder, setNewOrder] = useState<RoutineExercise[] | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const exercises = newOrder ?? savedExercises;

  const moveTo = useCallback(
    async (id: string, newIndex: number) => {
      const exercise = exercises.find((other) => other.id === id);
      if (!exercise || exercises.indexOf(exercise) === newIndex) return;

      const others = exercises.filter((other) => other !== exercise);
      const above = others.slice(0, newIndex);
      setNewOrder([...above, exercise, ...others.slice(newIndex)]);
      setHasFailed(false);
      try {
        await moveExercise(database, { routineId, id, idsAbove: above.map((other) => other.id) });
        await loadExercises();
      } catch {
        setHasFailed(true);
      }
      setNewOrder(null);
    },
    [database, exercises, loadExercises, routineId],
  );

  return { exercises, hasFailed, moveTo };
}
