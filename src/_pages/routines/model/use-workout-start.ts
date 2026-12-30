import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { startWorkout } from '../api/start-workout';

/** Shared by every card, because only one workout can start. */
export function useWorkoutStart() {
  const router = useRouter();
  const database = useSQLiteContext();
  const [startingRoutineId, setStartingRoutineId] = useState<string>();

  async function startAndOpen(routineId: string) {
    if (startingRoutineId) return;

    setStartingRoutineId(routineId);
    try {
      const id = await startWorkout(database, routineId);
      router.push({ pathname: '/workouts/[id]', params: { id } });
    } finally {
      setStartingRoutineId(undefined);
    }
  }

  return { startingRoutineId, startAndOpen };
}
