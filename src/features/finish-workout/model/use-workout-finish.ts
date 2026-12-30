import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { finishWorkout } from '../api/finish-workout';

/** Finishes the workout and opens its summary, with only the routines behind it. */
export function useWorkoutFinish(workoutId: string) {
  const router = useRouter();
  const database = useSQLiteContext();

  async function finish() {
    await finishWorkout(database, workoutId);
    router.dismissTo('/');
    router.push({ pathname: '/workouts/[id]/summary', params: { id: workoutId } });
  }

  return { finish };
}
