import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { signOut } from '../api/sign-out';

type SignOutQuestion = 'confirmation' | 'pendingChanges';

type SignOutOptions = {
  /** Loads the screen again, because the data can be deleted even if the session could not end. */
  onFailed: () => void;
};

export function useSignOut({ onFailed }: SignOutOptions) {
  const database = useSQLiteContext();
  const [question, setQuestion] = useState<SignOutQuestion>();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  function askForConfirmation() {
    setHasFailed(false);
    setQuestion('confirmation');
  }

  async function confirm() {
    setIsSigningOut(true);
    setHasFailed(false);
    try {
      const obstacle = await signOut(database, {
        losesPendingChanges: question === 'pendingChanges',
      });
      // Without obstacles, the screen is closing.
      if (!obstacle) return;
      setQuestion(obstacle);
    } catch {
      setHasFailed(true);
      onFailed();
    }
    setIsSigningOut(false);
  }

  return {
    question,
    isSigningOut,
    hasFailed,
    askForConfirmation,
    confirm,
    cancel: () => setQuestion(undefined),
  };
}
