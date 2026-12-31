import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { Button, ConfirmationPanel } from '@/shared/ui';

import { discardWorkout } from '../api/discard-workout';

type DiscardWorkoutProps = {
  workoutId: string;
  pressUnlessPaused: (action: () => void) => void;
};

export function DiscardWorkout({ workoutId, pressUnlessPaused }: DiscardWorkoutProps) {
  const router = useRouter();
  const database = useSQLiteContext();
  const [isConfirming, setIsConfirming] = useState(false);
  const [isDiscarding, setIsDiscarding] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  function askForConfirmation() {
    setHasFailed(false);
    setIsConfirming(true);
  }

  async function discardAndReturn() {
    setIsDiscarding(true);
    setHasFailed(false);
    try {
      await discardWorkout(database, workoutId);
    } catch {
      setIsDiscarding(false);
      setHasFailed(true);
      return;
    }
    router.dismissTo('/');
  }

  return (
    <>
      <Button
        label="Descartar entrenamiento"
        variant="plain"
        onPress={() => pressUnlessPaused(askForConfirmation)}
      />
      {isConfirming && (
        <ConfirmationPanel
          title="¿Descartar este entrenamiento?"
          message="Se borrará lo que registraste. No podrás recuperarlo."
          confirmLabel="Descartar entrenamiento"
          cancelLabel="Seguir entrenando"
          isRunning={isDiscarding}
          errorMessage={
            hasFailed ? 'No se pudo descartar el entrenamiento. Inténtalo de nuevo.' : undefined
          }
          onConfirm={discardAndReturn}
          onCancel={() => setIsConfirming(false)}
        />
      )}
    </>
  );
}
