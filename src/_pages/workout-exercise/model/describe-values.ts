import type { SetValues } from '@/entities/exercise';
import { describeResult } from '@/entities/workout';
import { formatWeight } from '@/shared/weight';

/** For example, "12 reps × 20 kg", "1:30" without weight, or "Al fallo × 30 kg" until it is done. */
export function describeValues({ reps, duration, weight, weightUnit }: SetValues) {
  const hasResult = reps !== null || duration !== null;
  const resultLabel = hasResult ? describeResult({ reps, duration }) : 'Al fallo';
  return weight === null ? resultLabel : `${resultLabel} × ${formatWeight(weight)} ${weightUnit}`;
}

/** For example, "8 reps × 30 kg, al fallo". */
export function describeLastResult(result: SetValues) {
  const values = describeValues(result);
  return result.isToFailure ? `${values}, al fallo` : values;
}
