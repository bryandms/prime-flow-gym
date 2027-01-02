import { toSetInput, type SetInput, type SetsInput } from '@/entities/exercise';
import type { WorkoutExercise, WorkoutSet } from '@/entities/workout';
import type { WeightUnit } from '@/shared/weight';

import { findSetValues } from './find-set-values';

/** The values of each set as the text of its fields. The pending ones have the chosen unit. */
export function toSetsInput({ sets, chosenUnit }: WorkoutExercise): SetsInput {
  return {
    sets: sets.map((set) =>
      set.completedAt === null
        ? showInUnit(toLoggedSetInput(set), chosenUnit)
        : toLoggedSetInput(set),
    ),
  };
}

export function toLoggedSetInput(set: WorkoutSet): SetInput {
  return toSetInput(findSetValues(set));
}

/** The set added after that one. To failure, its result is still unknown. */
export function toExtraSetInput(lastSet: WorkoutSet): SetInput {
  const lastInput = toLoggedSetInput(lastSet);
  return lastSet.isToFailure ? { ...lastInput, reps: '', duration: '' } : lastInput;
}

function showInUnit(input: SetInput, unit: WeightUnit | null): SetInput {
  return unit === null ? input : { ...input, weightUnit: unit };
}
