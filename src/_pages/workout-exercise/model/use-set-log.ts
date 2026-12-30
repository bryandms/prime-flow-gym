import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { setSchema, useSetsForm } from '@/entities/exercise';
import type { WorkoutExercise } from '@/entities/workout';

import { completeSet } from '../api/complete-set';
import { toSetsInput } from './to-sets-input';

type SetLogOptions = { onSaved: () => Promise<void> };

/** The form keeps what the user wrote in each set, also when they choose another one. */
export function useSetLog({ sets }: WorkoutExercise, { onSaved }: SetLogOptions) {
  const database = useSQLiteContext();
  const form = useSetsForm(toSetsInput(sets));
  const [chosenIndex, setChosenIndex] = useState<number>();

  const isPending = (index: number) => sets[index].completedAt === null;
  const currentIndex =
    chosenIndex !== undefined && isPending(chosenIndex)
      ? chosenIndex
      : sets.findIndex(({ completedAt }) => completedAt === null);

  async function completeCurrentSet() {
    const isValid = await form.trigger([
      `sets.${currentIndex}.reps`,
      `sets.${currentIndex}.weight`,
    ]);
    if (!isValid) return;

    const { reps, weight } = setSchema.parse(form.getValues(`sets.${currentIndex}`));
    await completeSet(database, { id: sets[currentIndex].id, reps, weight });
    await onSaved();
  }

  return { form, currentIndex, chooseSet: setChosenIndex, completeCurrentSet };
}
