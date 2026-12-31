import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { useDownloadCount } from '@/shared/sync';

import { findRoutine } from '../api/find-routine';

/** If it cannot be loaded, the exercise can still be added: the name is only a title. */
export function useRoutine(routineId: string) {
  const database = useSQLiteContext();
  const downloadCount = useDownloadCount();
  const [routine, setRoutine] = useState<Awaited<ReturnType<typeof findRoutine>>>(null);

  useEffect(() => {
    findRoutine(database, routineId).then(setRoutine, () => {});
  }, [database, downloadCount, routineId]);

  return { routineName: routine?.name ?? '', isRoutineDeleted: routine?.isDeleted ?? false };
}
