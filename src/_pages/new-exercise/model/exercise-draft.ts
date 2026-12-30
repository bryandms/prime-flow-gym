import { zodResolver } from '@hookform/resolvers/zod';
import { useSQLiteContext } from 'expo-sqlite';
import { createContext, use, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';

import { findRoutineName } from '../api/find-routine-name';
import { setsSchema, type SetsInput, type SetsValues } from './sets-schema';

export const EMPTY_SET = { reps: '', weight: '' };

const ExerciseDraftContext = createContext<ReturnType<typeof useNewDraft> | null>(null);

export const ExerciseDraftProvider = ExerciseDraftContext.Provider;

export function useNewDraft(routineId: string) {
  const routineName = useRoutineName(routineId);
  const [name, setName] = useState('');
  const setsForm = useForm<SetsInput, unknown, SetsValues>({
    resolver: zodResolver(setsSchema),
    defaultValues: { weightUnit: 'kg', sets: [EMPTY_SET] },
  });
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
