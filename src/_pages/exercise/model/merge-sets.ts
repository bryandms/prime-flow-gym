import type { SetsInput } from '@/entities/exercise';

type SetInput = SetsInput['sets'][number];

type MergedVersions = {
  /** What the form showed before the user wrote on it. */
  previous: SetsInput;
  written: SetsInput;
  /** What another device saved meanwhile. */
  incoming: SetsInput;
};

/**
 * What another device changed, with what the user wrote on top. A weight means nothing without its
 * unit: if the form keeps another unit than the incoming one, the weights on the screen stay too,
 * and the ones of new sets are left empty.
 */
export function mergeSets({ previous, written, incoming }: MergedVersions): SetsInput {
  const previousSets = new Map(previous.sets.map((set) => [set.savedId, set]));
  const writtenSets = new Map(written.sets.map((set) => [set.savedId, set]));
  const newSets = written.sets.filter(({ savedId }) => savedId === undefined);

  const hasWrittenWeights =
    newSets.some(({ weight }) => weight !== '') ||
    previous.sets.some(({ savedId, weight }) => {
      const writtenSet = writtenSets.get(savedId);
      return writtenSet !== undefined && writtenSet.weight !== weight;
    });
  const keepsUnit = hasWrittenWeights || written.weightUnit !== previous.weightUnit;
  const weightUnit = keepsUnit ? written.weightUnit : incoming.weightUnit;
  const keepsWeights = weightUnit !== incoming.weightUnit;

  const savedSets = incoming.sets.flatMap((incomingSet): SetInput[] => {
    const previousSet = previousSets.get(incomingSet.savedId);
    if (!previousSet) return [keepsWeights ? { ...incomingSet, weight: '' } : incomingSet];

    const writtenSet = writtenSets.get(incomingSet.savedId);
    if (!writtenSet) return [];

    const keepsReps = writtenSet.reps !== previousSet.reps;
    const keepsWeight = keepsWeights || writtenSet.weight !== previousSet.weight;
    return [
      {
        savedId: incomingSet.savedId,
        reps: keepsReps ? writtenSet.reps : incomingSet.reps,
        weight: keepsWeight ? writtenSet.weight : incomingSet.weight,
      },
    ];
  });

  return { weightUnit, sets: [...savedSets, ...newSets] };
}
