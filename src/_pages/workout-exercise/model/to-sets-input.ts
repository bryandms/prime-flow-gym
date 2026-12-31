import { toSetInput, type SetInput, type SetsInput } from '@/entities/exercise';
import type { WorkoutSet } from '@/entities/workout';

import { findSetValues } from './find-set-values';

/** The values of each set as the text of its fields. */
export function toSetsInput(sets: WorkoutSet[]): SetsInput {
  return { sets: sets.map(toLoggedSetInput) };
}

export function toLoggedSetInput(set: WorkoutSet): SetInput {
  return toSetInput(findSetValues(set));
}

/** The set added after that one. To failure, its result is still unknown. */
export function toExtraSetInput(lastSet: WorkoutSet): SetInput {
  const lastInput = toLoggedSetInput(lastSet);
  return lastSet.isToFailure ? { ...lastInput, reps: '', duration: '' } : lastInput;
}
