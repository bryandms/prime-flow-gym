import { useSQLiteContext } from 'expo-sqlite';

import { endRest } from '../api/end-rest';
import { startRest } from '../api/start-rest';

type RestTimerOptions = {
  workoutId: string;
  /** Loads the workout, which has the rest. */
  onChanged: () => Promise<unknown>;
};

export function useRestTimer({ workoutId, onChanged }: RestTimerOptions) {
  const database = useSQLiteContext();

  /** Without loading the workout, because the set that starts it does it later. */
  async function start(setId: string) {
    await startRest(database, { workoutId, setId });
  }

  async function skip() {
    await endRest(database, workoutId);
    await onChanged();
  }

  return { start, skip };
}
