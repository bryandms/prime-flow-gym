import type { SetInput, SetsInput } from '@/entities/exercise';

/**
 * The weight that each saved set shows unless the user writes another one, so a different weight on
 * the screen was written. It is the saved weight, except while the set keeps another unit.
 */
export type UnwrittenWeights = Map<SetInput['savedId'], string>;

type MergedVersions = {
  /** The saved version that the form changes. */
  previous: SetsInput;
  /** What the form shows. */
  shown: SetsInput;
  unwrittenWeights: UnwrittenWeights;
  /** The version that is saved now. */
  incoming: SetsInput;
};

/**
 * The incoming version, with what the user wrote on top. A weight means nothing without its unit:
 * a set keeps the unit on the screen only if the user chose it or wrote the weight of that set, and
 * while it differs from the incoming one, its weight on the screen stays too.
 */
export function mergeSets({ previous, shown, unwrittenWeights, incoming }: MergedVersions) {
  const previousSets = new Map(previous.sets.map((set) => [set.savedId, set]));
  const shownSets = new Map(shown.sets.map((set) => [set.savedId, set]));
  const newSets = shown.sets.filter(({ savedId }) => savedId === undefined);

  const isWritten = ({ savedId, weight }: SetInput) => unwrittenWeights.get(savedId) !== weight;
  const mergedUnwrittenWeights: UnwrittenWeights = new Map();
  const savedSets = incoming.sets.flatMap((incomingSet): SetInput[] => {
    const { savedId } = incomingSet;
    const previousSet = previousSets.get(savedId);
    const shownSet = shownSets.get(savedId);
    if (!previousSet) {
      mergedUnwrittenWeights.set(savedId, incomingSet.weight);
      return [incomingSet];
    }
    if (!shownSet) return [];

    // The mark takes the place of the reps or the time, so writing one keeps the other as it is shown.
    const hasWrittenResult =
      shownSet.reps !== previousSet.reps ||
      shownSet.duration !== previousSet.duration ||
      shownSet.isToFailure !== previousSet.isToFailure;
    const hasChosenUnit = shownSet.weightUnit !== previousSet.weightUnit;
    const keepsUnit = hasChosenUnit || isWritten(shownSet);
    const weightUnit = keepsUnit ? shownSet.weightUnit : incomingSet.weightUnit;
    const unwrittenWeight =
      weightUnit === incomingSet.weightUnit
        ? incomingSet.weight
        : (unwrittenWeights.get(savedId) ?? '');
    mergedUnwrittenWeights.set(savedId, unwrittenWeight);
    return [
      {
        savedId,
        reps: shownSet.reps === previousSet.reps ? incomingSet.reps : shownSet.reps,
        duration:
          shownSet.duration === previousSet.duration ? incomingSet.duration : shownSet.duration,
        isToFailure: hasWrittenResult ? shownSet.isToFailure : incomingSet.isToFailure,
        weight: isWritten(shownSet) ? shownSet.weight : unwrittenWeight,
        weightUnit,
      },
    ];
  });

  return {
    values: {
      sets: [...savedSets, ...newSets],
      restSeconds:
        shown.restSeconds === previous.restSeconds ? incoming.restSeconds : shown.restSeconds,
    },
    unwrittenWeights: mergedUnwrittenWeights,
  };
}

/** True when a set is again in the unit of its saved weight, but shows another one in its place. */
export function hidesSavedWeights(
  shown: SetsInput,
  { saved, unwrittenWeights }: { saved: SetsInput; unwrittenWeights: UnwrittenWeights },
) {
  const savedSets = new Map(saved.sets.map((set) => [set.savedId, set]));
  return shown.sets.some(({ savedId, weightUnit }) => {
    const savedSet = savedSets.get(savedId);
    if (savedSet?.weightUnit !== weightUnit) return false;
    return unwrittenWeights.get(savedId) !== savedSet.weight;
  });
}

export function listWeights({ sets }: SetsInput): UnwrittenWeights {
  return new Map(sets.map(({ savedId, weight }) => [savedId, weight]));
}
