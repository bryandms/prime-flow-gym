import { formatWeight } from '@/shared/weight';

import { formatDuration } from './duration-text';
import type { SetInput, SetValues } from './sets-schema';

/** The values of a set as the text of its fields, which are empty without a value. */
export function toSetInput({
  savedId,
  reps,
  duration,
  isToFailure,
  weight,
  weightUnit,
}: SetValues): SetInput {
  return {
    savedId,
    reps: reps === null ? '' : String(reps),
    duration: formatDuration(duration),
    isToFailure,
    weight: formatWeight(weight),
    weightUnit,
  };
}
