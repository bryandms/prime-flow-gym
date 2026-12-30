import { usePreventRemove, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import type { SavedExercise } from '../api/find-exercise';
import { removeExercise } from '../api/remove-exercise';

/** Removes the exercise and returns to its routine, which offers to undo it. */
export function useExerciseRemoval({ id, routineId }: SavedExercise) {
  const router = useRouter();
  const database = useSQLiteContext();
  const [isRemoving, setIsRemoving] = useState(false);
  const [hasRemovalFailed, setHasRemovalFailed] = useState(false);
  const disablePrevention = usePreventRemove(isRemoving, () => {});

  async function removeAndReturn() {
    setIsRemoving(true);
    setHasRemovalFailed(false);
    try {
      await removeExercise(database, id);
    } catch {
      setHasRemovalFailed(true);
      return;
    } finally {
      setIsRemoving(false);
    }
    disablePrevention();
    router.dismissTo({
      pathname: '/routines/[id]',
      params: { id: routineId, removedExerciseId: id },
    });
  }

  return { isRemoving, hasRemovalFailed, removeAndReturn };
}
