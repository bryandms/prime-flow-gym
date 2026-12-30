import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import type { Workout } from '@/entities/workout';

import { finishWorkout } from '../api/finish-workout';
import { describePendingExercises } from './describe-pending-exercises';

export const FINISH_ERROR = 'No se pudo finalizar el entrenamiento. Inténtalo de nuevo.';

export type WorkoutFinish = ReturnType<typeof useWorkoutFinish>;

/** Finishes the workout and opens its summary, with only the routines behind it. */
export function useWorkoutFinish() {
  const router = useRouter();
  const database = useSQLiteContext();
  const [isConfirming, setIsConfirming] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  async function finish(workout: Workout) {
    if (isFinishing) return;

    setIsFinishing(true);
    setHasFailed(false);
    try {
      await finishWorkout(database, workout);
    } catch {
      setIsFinishing(false);
      setHasFailed(true);
      return;
    }
    router.dismissTo('/');
    router.push({ pathname: '/workouts/[id]/summary', params: { id: workout.id } });
  }

  function finishOrAsk(workout: Workout) {
    const hasPendingExercises = describePendingExercises(workout) !== undefined;
    setIsConfirming(hasPendingExercises);
    if (!hasPendingExercises) finish(workout);
  }

  function keepTraining() {
    setIsConfirming(false);
    setHasFailed(false);
  }

  return {
    isConfirming,
    isFinishing,
    hasFailed,
    finish,
    finishOrAsk,
    keepTraining,
  };
}
