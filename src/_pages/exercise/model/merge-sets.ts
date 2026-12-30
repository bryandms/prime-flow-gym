import type { SetsInput } from '@/entities/exercise';

type SetInput = SetsInput['sets'][number];

/**
 * The weight that each saved set shows unless the user writes another one, so a different weight on
 * the screen was written. It is the saved weight, except while the form keeps another unit.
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
 * while the form keeps another unit than the incoming one, the weights on the screen stay too, and
 * the ones of new sets are left empty.
 */
export function mergeSets({ previous, shown, unwrittenWeights, incoming }: MergedVersions) {
  const previousSets = new Map(previous.sets.map((set) => [set.savedId, set]));
  const shownSets = new Map(shown.sets.map((set) => [set.savedId, set]));
  const newSets = shown.sets.filter(({ savedId }) => savedId === undefined);

  const isWritten = ({ savedId, weight }: SetInput) => unwrittenWeights.get(savedId) !== weight;
  const hasWrittenWeights = shown.sets.some((set) =>
    set.savedId === undefined ? set.weight !== '' : isWritten(set),
  );
  const keepsUnit = hasWrittenWeights || shown.weightUnit !== previous.weightUnit;
  const weightUnit = keepsUnit ? shown.weightUnit : incoming.weightUnit;
  const keepsWeights = weightUnit !== incoming.weightUnit;

  const mergedUnwrittenWeights: UnwrittenWeights = new Map();
  const savedSets = incoming.sets.flatMap((incomingSet): SetInput[] => {
    const { savedId } = incomingSet;
    const previousSet = previousSets.get(savedId);
    const shownSet = shownSets.get(savedId);
    if (previousSet && !shownSet) return [];

    const unwrittenWeight = keepsWeights
      ? (unwrittenWeights.get(savedId) ?? '')
      : incomingSet.weight;
    mergedUnwrittenWeights.set(savedId, unwrittenWeight);
    if (!shownSet) return [{ ...incomingSet, weight: unwrittenWeight }];

    return [
      {
        savedId,
        reps: shownSet.reps === previousSet?.reps ? incomingSet.reps : shownSet.reps,
        weight: isWritten(shownSet) ? shownSet.weight : unwrittenWeight,
      },
    ];
  });

  return {
    values: { weightUnit, sets: [...savedSets, ...newSets] },
    unwrittenWeights: mergedUnwrittenWeights,
  };
}

/** True when the form is again in the unit of the saved weights, but shows others in their place. */
export function hidesSavedWeights(
  shown: SetsInput,
  { saved, unwrittenWeights }: { saved: SetsInput; unwrittenWeights: UnwrittenWeights },
) {
  if (shown.weightUnit !== saved.weightUnit) return false;
  return saved.sets.some(({ savedId, weight }) => {
    const unwrittenWeight = unwrittenWeights.get(savedId);
    return unwrittenWeight !== undefined && unwrittenWeight !== weight;
  });
}

export function listWeights({ sets }: SetsInput): UnwrittenWeights {
  return new Map(sets.map(({ savedId, weight }) => [savedId, weight]));
}
