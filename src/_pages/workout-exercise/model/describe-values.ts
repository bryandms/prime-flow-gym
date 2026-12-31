import type { SetValues } from '@/entities/exercise';
import { describeResult } from '@/entities/workout';
import { formatWeight } from '@/shared/weight';

/** For example, "12 reps × 20 kg", or "1:30" without weight. */
export function describeValues({ weight, weightUnit, ...result }: SetValues) {
  const resultLabel = describeResult(result);
  return weight === null ? resultLabel : `${resultLabel} × ${formatWeight(weight)} ${weightUnit}`;
}
