import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { Button } from '@/shared/ui';

import { deleteRoutine } from '../api/delete-routine';
import type { SavedRoutine } from '../api/find-routine';
import { DeletePanel } from './delete-panel';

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
        <DeletePanel
          routineName={routine.name}
          isDeleting={isDeleting}
          hasFailed={hasFailed}
          onConfirm={deleteAndReturn}
          onCancel={() => setIsConfirming(false)}
        />
      )}
    </>
  );
}
