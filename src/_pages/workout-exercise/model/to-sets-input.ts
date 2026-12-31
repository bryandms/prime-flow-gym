import type { SetsInput } from '@/entities/exercise';
import type { WorkoutSet } from '@/entities/workout';
import { formatWeight } from '@/shared/weight';

import { findSetValues } from './find-set-values';

/** The values of each set as the text of its fields. */
export function toSetsInput(sets: WorkoutSet[]): SetsInput {
  return { sets: sets.map(toSetInput) };
}

export function toSetInput(set: WorkoutSet): SetsInput['sets'][number] {
  const { reps, weight, weightUnit } = findSetValues(set);
  return { reps: String(reps), weight: formatWeight(weight), weightUnit };
}
