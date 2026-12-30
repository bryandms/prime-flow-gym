import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { Button, ConfirmationPanel } from '@/shared/ui';

import { deleteRoutine } from '../api/delete-routine';
import type { SavedRoutine } from '../api/find-routine';

export function DeleteRoutine({ routine }: { routine: SavedRoutine }) {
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
      await deleteRoutine(database, routine.id);
    } catch {
      setIsDeleting(false);
      setHasFailed(true);
      return;
    }
    router.back();
  }

  return (
    <>
      <Button label="Eliminar rutina" variant="secondary" onPress={askForConfirmation} />
      {isConfirming && (
        <ConfirmationPanel
          title={`¿Eliminar ${routine.name}?`}
          message="No podrás recuperarla."
          confirmLabel="Eliminar rutina"
          cancelLabel="Cancelar"
          isRunning={isDeleting}
          errorMessage={
            hasFailed ? 'No se pudo eliminar la rutina. Inténtalo de nuevo.' : undefined
          }
          onConfirm={deleteAndReturn}
          onCancel={() => setIsConfirming(false)}
        />
      )}
    </>
  );
}
