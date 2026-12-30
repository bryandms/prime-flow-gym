import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { startWorkout } from '../api/start-workout';

type WorkoutStartOptions = {
  /** Loads the workout in the list, which then stops offering to start one. */
  onStarted: () => Promise<unknown>;
};

/** Shared by every card, because only one workout can start. */
export function useWorkoutStart({ onStarted }: WorkoutStartOptions) {
  const router = useRouter();
  const database = useSQLiteContext();
  const [startingRoutineId, setStartingRoutineId] = useState<string>();
  const [failedRoutineId, setFailedRoutineId] = useState<string>();

  async function startAndOpen(routineId: string) {
    if (startingRoutineId) return;

    setStartingRoutineId(routineId);
    setFailedRoutineId(undefined);
    try {
      const id = await startWorkout(database, routineId);
      router.push({ pathname: '/workouts/[id]', params: { id } });
      // Until the list has the workout, another press would try to start a second one.
      await onStarted();
    } catch {
      setFailedRoutineId(routineId);
    } finally {
      setStartingRoutineId(undefined);
    }
  }

  return { startingRoutineId, failedRoutineId, startAndOpen };
}
