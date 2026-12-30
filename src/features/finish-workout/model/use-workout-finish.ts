import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import type { Workout } from '@/entities/workout';

import { finishWorkout } from '../api/finish-workout';
import { describePendingExercises } from './describe-pending-exercises';

export type WorkoutFinish = ReturnType<typeof useWorkoutFinish>;

/** Finishes the workout and opens its summary, with only the routines behind it. */
export function useWorkoutFinish() {
  const router = useRouter();
  const database = useSQLiteContext();
  const [isConfirming, setIsConfirming] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);

  async function finish({ id }: Workout) {
    if (isFinishing) return;

    setIsFinishing(true);
    await finishWorkout(database, id);
    router.dismissTo('/');
    router.push({ pathname: '/workouts/[id]/summary', params: { id } });
  }

  function finishOrAsk(workout: Workout) {
    if (describePendingExercises(workout)) setIsConfirming(true);
    else finish(workout);
  }

  return {
    isConfirming,
    isFinishing,
    finish,
    finishOrAsk,
    keepTraining: () => setIsConfirming(false),
  };
}
