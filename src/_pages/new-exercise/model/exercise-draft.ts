import { useSQLiteContext } from 'expo-sqlite';
import { createContext, use, useEffect, useState } from 'react';

import { EMPTY_SET, useSetsForm } from '@/entities/exercise';
import type { ExerciseType } from '@/shared/exercise-type';
import { useDownloadCount } from '@/shared/sync';

import { findRoutine } from '../api/find-routine';

const ExerciseDraftContext = createContext<ReturnType<typeof useNewDraft> | null>(null);

export const ExerciseDraftProvider = ExerciseDraftContext.Provider;

export function useNewDraft(routineId: string) {
  const { routineName, isRoutineDeleted } = useRoutine(routineId);
  const [name, setName] = useState('');
  const [type, setType] = useState<ExerciseType>('reps');
  const setsForm = useSetsForm(type, { sets: [EMPTY_SET], restSeconds: null });

  // The sets of another type have other fields, so what was written is not valid any more.
  function chooseType(chosenType: ExerciseType) {
    if (chosenType === type) return;
    setType(chosenType);
    setsForm.reset({ sets: [EMPTY_SET], restSeconds: setsForm.getValues('restSeconds') });
  }

  return { routineId, routineName, isRoutineDeleted, name, setName, type, chooseType, setsForm };
}

/** If it cannot be loaded, the exercise can still be added: the name is only a title. */
function useRoutine(routineId: string) {
  const database = useSQLiteContext();
  const downloadCount = useDownloadCount();
  const [routine, setRoutine] = useState<Awaited<ReturnType<typeof findRoutine>>>(null);

  useEffect(() => {
    findRoutine(database, routineId).then(setRoutine, () => {});
  }, [database, downloadCount, routineId]);

  return { routineName: routine?.name ?? '', isRoutineDeleted: routine?.isDeleted ?? false };
}

export function useExerciseDraft() {
  const draft = use(ExerciseDraftContext);
  if (!draft) throw new Error('The exercise draft is only available while adding an exercise.');
  return draft;
}
