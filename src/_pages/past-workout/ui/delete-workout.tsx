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

  async function deleteAndReturn() {
    setIsDeleting(true);
    await deleteWorkout(database, workoutId);
    router.back();
  }

  return (
    <>
      <Button
        label="Eliminar entrenamiento"
        variant="secondary"
        onPress={() => setIsConfirming(true)}
      />
      {isConfirming && (
        <ConfirmationPanel
          title="¿Eliminar este entrenamiento?"
          message="No podrás recuperarlo."
          confirmLabel="Eliminar entrenamiento"
          cancelLabel="Cancelar"
          isRunning={isDeleting}
          onConfirm={deleteAndReturn}
          onCancel={() => setIsConfirming(false)}
        />
      )}
    </>
  );
}
