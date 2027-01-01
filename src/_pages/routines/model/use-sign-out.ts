import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { findWorkoutInProgress } from '@/entities/workout';
import { useIsOffline } from '@/shared/network';

import { signOut, type SignOutObstacle } from '../api/sign-out';

type SignOutOptions = {
  /** Loads the screen again, because the data can be deleted even if the session could not end. */
  onFailed: () => void;
};

export function useSignOut({ onFailed }: SignOutOptions) {
  const database = useSQLiteContext();
  const isOffline = useIsOffline();
  const [panel, setPanel] = useState<'confirmation' | SignOutObstacle>();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  async function askForConfirmation() {
    setHasFailed(false);
    // If it cannot be read, signing out checks it again and says it.
    const workout = await findWorkoutInProgress(database).catch(() => null);
    setPanel(workout ? 'workoutInProgress' : 'confirmation');
  }

  async function confirm() {
    setIsSigningOut(true);
    setHasFailed(false);
    try {
      const obstacle = await signOut(database, {
        losesPendingChanges: panel === 'pendingChanges',
        isOffline,
      });
      // Without obstacles, the screen is closing.
      if (!obstacle) return;
      setPanel(obstacle);
    } catch {
      setHasFailed(true);
      onFailed();
    }
    setIsSigningOut(false);
  }

  return {
    panel,
    isSigningOut,
    hasFailed,
    askForConfirmation,
    confirm,
    cancel: () => setPanel(undefined),
  };
}
