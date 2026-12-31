import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { Button, ConfirmationPanel } from '@/shared/ui';

import { deleteWorkout } from '../api/delete-workout';

export function DeleteWorkout({ workoutId }: { workoutId: string }) {
  const router = useRouter();
  const database = useSQLiteContext();
  const [isConfirming, setIsConfirming] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  function askForConfirmation() {
    setHasFailed(false);
    setIsConfirming(true);
  }

  async function deleteAndReturn() {
    setIsDeleting(true);
    setHasFailed(false);
    try {
      await deleteWorkout(database, workoutId);
    } catch {
      setIsDeleting(false);
      setHasFailed(true);
      return;
    }
    router.back();
  }

  return (
    <>
      <Button label="Eliminar entrenamiento" variant="secondary" onPress={askForConfirmation} />
      {isConfirming && (
        <ConfirmationPanel
          title="¿Eliminar este entrenamiento?"
          message="No podrás recuperarlo."
          confirmLabel="Eliminar entrenamiento"
          cancelLabel="Cancelar"
          isRunning={isDeleting}
          errorMessage={
            hasFailed ? 'No se pudo eliminar el entrenamiento. Inténtalo de nuevo.' : undefined
          }
          onConfirm={deleteAndReturn}
          onCancel={() => setIsConfirming(false)}
        />
      )}
    </>
  );
}
