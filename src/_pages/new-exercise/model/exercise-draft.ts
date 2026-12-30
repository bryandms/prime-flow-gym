import { useSQLiteContext } from 'expo-sqlite';
import { createContext, use, useEffect, useState } from 'react';

import { EMPTY_SET, useSetsForm } from '@/entities/exercise';

import { findRoutineName } from '../api/find-routine-name';

const ExerciseDraftContext = createContext<ReturnType<typeof useNewDraft> | null>(null);

export const ExerciseDraftProvider = ExerciseDraftContext.Provider;

export function useNewDraft(routineId: string) {
  const routineName = useRoutineName(routineId);
  const [name, setName] = useState('');
  const setsForm = useSetsForm({ weightUnit: 'kg', sets: [EMPTY_SET] });
  return { routineId, routineName, name, setName, setsForm };
}

/** Only a title: without it, the exercise can still be added. */
function useRoutineName(routineId: string) {
  const database = useSQLiteContext();
  const [routineName, setRoutineName] = useState('');

  useEffect(() => {
    findRoutineName(database, routineId).then(
      (savedName) => setRoutineName(savedName ?? ''),
      () => {},
    );
  }, [database, routineId]);

  return routineName;
}

export function useExerciseDraft() {
  const draft = use(ExerciseDraftContext);
  if (!draft) throw new Error('The exercise draft is only available while adding an exercise.');
  return draft;
}
