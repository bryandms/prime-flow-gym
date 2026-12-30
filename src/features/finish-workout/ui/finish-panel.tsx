import type { Workout } from '@/entities/workout';
import { ConfirmationPanel } from '@/shared/ui';

import { describePendingExercises } from '../model/describe-pending-exercises';
import type { WorkoutFinish } from '../model/use-workout-finish';

type FinishPanelProps = { workout: Workout; workoutFinish: WorkoutFinish };

/** Asks before finishing, only when something is pending. */
export function FinishPanel({ workout, workoutFinish }: FinishPanelProps) {
  const { isConfirming, isFinishing, finish, keepTraining } = workoutFinish;
  if (!isConfirming) return null;

  return (
    <ConfirmationPanel
      title="¿Finalizar con ejercicios pendientes?"
      message={describePendingExercises(workout) ?? ''}
      confirmLabel="Finalizar entrenamiento"
      cancelLabel="Seguir entrenando"
      isRunning={isFinishing}
      onConfirm={() => finish(workout)}
      onCancel={keepTraining}
    />
  );
}
