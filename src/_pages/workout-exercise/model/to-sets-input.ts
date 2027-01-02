import { toSetInput, type SetInput, type SetsInput } from '@/entities/exercise';
import type { WorkoutExercise, WorkoutSet } from '@/entities/workout';
import { formatWeight, type WeightUnit } from '@/shared/weight';

import { findSetValues } from './find-set-values';

/** The values of each set as the text of its fields. */
export function toSetsInput({ sets, chosenUnit }: WorkoutExercise): SetsInput {
  return {
    sets: sets.map((set) =>
      set.completedAt === null ? toPendingSetInput(set, chosenUnit) : toLoggedSetInput(set),
    ),
  };
}

export function toLoggedSetInput(set: WorkoutSet): SetInput {
  return toSetInput(findSetValues(set));
}

/** What is planned for the set, even if it is done, to log it in the chosen unit. */
export function toPendingSetInput(set: WorkoutSet, chosenUnit: WeightUnit | null): SetInput {
  return showInUnit(toLoggedSetInput({ ...set, completedAt: null }), chosenUnit);
}

/** The set added after the last one. To failure, its result is still unknown. */
export function toExtraSetInput({ sets, chosenUnit }: WorkoutExercise): SetInput {
  const lastSet = sets[sets.length - 1];
  const lastInput = showInUnit(toLoggedSetInput(lastSet), chosenUnit);
  return lastSet.isToFailure ? { ...lastInput, reps: '', duration: '' } : lastInput;
}

/** A weight is never shown in a unit that is not its own. */
function showInUnit(input: SetInput, unit: WeightUnit | null): SetInput {
  if (unit === null || unit === input.weightUnit) return input;
  return { ...input, weight: '', weightUnit: unit };
}

type UnitChange = { set: WorkoutSet; unit: WeightUnit; isWeightWritten: boolean };

/**
 * For a pending set. Keeps the weight that the user wrote, without converting it. The planned one is
 * only shown in its own unit.
 */
export function changeUnit(input: SetInput, { set, unit, isWeightWritten }: UnitChange): SetInput {
  if (unit === input.weightUnit) return input;
  const weight = isWeightWritten ? input.weight : toPendingSetInput(set, unit).weight;
  return { ...input, weight, weightUnit: unit };
}

/** Whether the weight is not the planned one: another number, or the same in the other unit. */
export function hasOwnWeight({ weight, weightUnit }: SetInput, set: WorkoutSet) {
  const isPlanned =
    weight === formatWeight(set.plannedWeight) && weightUnit === set.plannedWeightUnit;
  return weight !== '' && !isPlanned;
}
