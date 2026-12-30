import { useSQLiteContext } from 'expo-sqlite';

import { Snackbar } from '@/shared/ui';

import type { RemovedExercise } from '../api/find-removed-exercise';
import { restoreExercise } from '../api/restore-exercise';

type UndoRemovalProps = {
  exercise: RemovedExercise;
  onRestored: () => void;
  onTimeout: () => void;
};

export function UndoRemoval({ exercise, onRestored, onTimeout }: UndoRemovalProps) {
  const database = useSQLiteContext();

  async function restore() {
    await restoreExercise(database, exercise.id);
    onRestored();
  }

  return (
    <Snackbar
      message={`${exercise.name} quitado`}
      actionLabel="Deshacer"
      onAction={restore}
      onTimeout={onTimeout}
    />
  );
}
