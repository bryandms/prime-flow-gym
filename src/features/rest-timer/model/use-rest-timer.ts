import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { askForAlertPermission, updateRestAlert } from '@/entities/workout';

import { addTime, restartRest } from '../api/change-rest';
import { endRest } from '../api/end-rest';
import { startRest } from '../api/start-rest';

type RestTimerOptions = {
  workoutId: string;
  /** Loads the workout, which has the rest. */
  onChanged: () => Promise<unknown>;
};

export type RestTimer = ReturnType<typeof useRestTimer>;

export function useRestTimer({ workoutId, onChanged }: RestTimerOptions) {
  const database = useSQLiteContext();
  const [hasFailed, setHasFailed] = useState(false);

  /** Never fails, because the set is already saved. The caller loads the workout. */
  function start(setId: string) {
    return save(async () => {
      const hasStarted = await startRest(database, { workoutId, setId });
      updateRestAlert(database);
      if (hasStarted) askForAlertPermission(database);
    });
  }

  async function change(saveChange: () => Promise<void>) {
    await save(async () => {
      await saveChange();
      updateRestAlert(database);
    });
    await onChanged();
  }

  async function save(saveChange: () => Promise<void>) {
    setHasFailed(false);
    try {
      await saveChange();
    } catch {
      setHasFailed(true);
    }
  }

  return {
    hasFailed,
    start,
    skip: () => change(() => endRest(database, workoutId)),
    restart: () => change(() => restartRest(database, workoutId)),
    addTime: (seconds: number) => change(() => addTime(database, { workoutId, seconds })),
  };
}
