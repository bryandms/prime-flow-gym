import { useSQLiteContext } from 'expo-sqlite';

import { endRest } from '../api/end-rest';

type RestTimerOptions = {
  workoutId: string;
  /** Loads the workout, which has the rest. */
  onChanged: () => Promise<unknown>;
};

export function useRestTimer({ workoutId, onChanged }: RestTimerOptions) {
  const database = useSQLiteContext();

  async function skip() {
    await endRest(database, workoutId);
    await onChanged();
  }

  return { skip };
}
