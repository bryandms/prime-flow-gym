import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { startWorkout } from '../api/start-workout';

/** Shared by every card, because only one workout can start. */
export function useWorkoutStart() {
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
    } catch {
      setFailedRoutineId(routineId);
    } finally {
      setStartingRoutineId(undefined);
    }
  }

  return { startingRoutineId, failedRoutineId, startAndOpen };
}
