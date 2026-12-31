import { toSetInput, type SetsInput } from '@/entities/exercise';

import type { SavedExercise } from '../api/find-exercise';

/** The saved sets as the text of their fields, and the rest time. */
export function toSetsInput({ sets, restSeconds }: SavedExercise): SetsInput {
  return { sets: sets.map(({ id, ...set }) => toSetInput({ ...set, savedId: id })), restSeconds };
}
