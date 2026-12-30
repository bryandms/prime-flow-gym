import type { Workout } from '@/entities/workout';
import { ConfirmationPanel } from '@/shared/ui';

import { describePendingExercises } from '../model/describe-pending-exercises';
import { FINISH_ERROR, type WorkoutFinish } from '../model/use-workout-finish';

type FinishPanelProps = { workout: Workout; workoutFinish: WorkoutFinish };

/** Asks before finishing, only when something is pending. */
export function FinishPanel({ workout, workoutFinish }: FinishPanelProps) {
  const { isConfirming, isFinishing, hasFailed, finish, keepTraining } = workoutFinish;
  const pendingExercises = describePendingExercises(workout);
  if (!isConfirming || !pendingExercises) return null;

  return (
    <ConfirmationPanel
      title="¿Finalizar con ejercicios pendientes?"
      message={pendingExercises}
      confirmLabel="Finalizar entrenamiento"
      cancelLabel="Seguir entrenando"
      isRunning={isFinishing}
      errorMessage={hasFailed ? FINISH_ERROR : undefined}
      onConfirm={() => finish(workout)}
      onCancel={keepTraining}
    />
  );
}
