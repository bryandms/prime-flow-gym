import { useSQLiteContext } from 'expo-sqlite';

import { addTime, restartRest } from '../api/change-rest';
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

  async function change(save: () => Promise<void>) {
    await save();
    await onChanged();
  }

  return {
    start,
    skip: () => change(() => endRest(database, workoutId)),
    restart: () => change(() => restartRest(database, workoutId)),
    addTime: (seconds: number) => change(() => addTime(database, { workoutId, seconds })),
  };
}
