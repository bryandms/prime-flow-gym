import { createContext, use, useState } from 'react';

import { EMPTY_SET, plannedSetSchemas, useSetsForm } from '@/entities/exercise';
import type { ExerciseType } from '@/shared/exercise-type';

import type { ExerciseDetails } from './details-schema';
import { useRoutine } from './use-routine';

const ExerciseDraftContext = createContext<ReturnType<typeof useNewDraft> | null>(null);

export const ExerciseDraftProvider = ExerciseDraftContext.Provider;

export function useNewDraft(routineId: string) {
  const { routineName, isRoutineDeleted } = useRoutine(routineId);
  const [details, setDetails] = useState<ExerciseDetails>();
  const [type, setType] = useState<ExerciseType>('reps');
  const setsForm = useSetsForm(plannedSetSchemas[type], { sets: [EMPTY_SET], restSeconds: null });

  // The sets of another type have other fields, so what was written is not valid any more.
  function chooseType(chosenType: ExerciseType) {
    if (chosenType === type) return;
    setType(chosenType);
    setsForm.reset({ sets: [EMPTY_SET], restSeconds: setsForm.getValues('restSeconds') });
  }

  return {
    routineId,
    routineName,
    isRoutineDeleted,
    /** Undefined until the first screen is filled in. */
    details,
    setDetails,
    type,
    chooseType,
    setsForm,
  };
}

export function useExerciseDraft() {
  const draft = use(ExerciseDraftContext);
  if (!draft) throw new Error('The exercise draft is only available while adding an exercise.');
  return draft;
}
