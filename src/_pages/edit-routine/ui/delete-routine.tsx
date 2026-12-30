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

  async function deleteAndReturn() {
    setIsDeleting(true);
    await deleteRoutine(database, routine.id);
    router.back();
  }

  return (
    <>
      <Button label="Eliminar rutina" variant="secondary" onPress={() => setIsConfirming(true)} />
      {isConfirming && (
        <DeletePanel
          routineName={routine.name}
          isDeleting={isDeleting}
          onConfirm={deleteAndReturn}
          onCancel={() => setIsConfirming(false)}
        />
      )}
    </>
  );
}
