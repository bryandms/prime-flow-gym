import { countReps } from '@/entities/workout';
import { formatWeight, type WeightUnit } from '@/shared/weight';

type SetValues = { reps: number | null; weight: number | null; weightUnit: WeightUnit };

/** For example, "12 reps × 20 kg", or "12 reps" without weight. */
export function describeValues({ reps, weight, weightUnit }: SetValues) {
  const repsLabel = countReps(reps);
  return weight === null ? repsLabel : `${repsLabel} × ${formatWeight(weight)} ${weightUnit}`;
}
