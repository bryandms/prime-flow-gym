import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { ErrorMessage, Snackbar, spacing } from '@/shared/ui';

import type { RemovedExercise } from '../api/find-removed-exercise';
import { restoreExercise } from '../api/restore-exercise';

type UndoRemovalProps = {
  exercise: RemovedExercise;
  onRestored: () => void;
  onTimeout: () => void;
};

export function UndoRemoval({ exercise, onRestored, onTimeout }: UndoRemovalProps) {
  const database = useSQLiteContext();
  const [isRestoring, setIsRestoring] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  async function restore() {
    setIsRestoring(true);
    setHasFailed(false);
    try {
      await restoreExercise(database, exercise.id);
    } catch {
      setIsRestoring(false);
      setHasFailed(true);
      return;
    }
    onRestored();
  }

  return (
    <>
      {hasFailed && (
        <ErrorMessage message="No se pudo deshacer. Inténtalo de nuevo." style={styles.error} />
      )}
      <Snackbar
        message={`${exercise.name} quitado`}
        actionLabel="Deshacer"
        // After a failure it stays, because the user still has something to do.
        isTimed={!isRestoring && !hasFailed}
        onAction={() => {
          if (!isRestoring) restore();
        }}
        onTimeout={onTimeout}
      />
    </>
  );
}

const styles = StyleSheet.create({
  error: {
    marginBottom: spacing.medium,
    textAlign: 'center',
  },
});
