import { usePreventRemove } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';

import { setSchema, useSetsForm } from '@/entities/exercise';
import type { WorkoutExercise } from '@/entities/workout';

import { completeSet } from '../api/complete-set';
import { toSetsInput } from './to-sets-input';

/** Longer than the time between the two taps of a double tap. */
const PAUSE_AFTER_SAVING = 500;

export type SetLogOptions = {
  isSaving: boolean;
  onSavingChange: (isSaving: boolean) => void;
  onSaved: () => Promise<void>;
};

/** The form keeps what the user wrote in each set, also when they choose another one. */
export function useSetLog(
  { sets }: WorkoutExercise,
  { isSaving, onSavingChange, onSaved }: SetLogOptions,
) {
  const database = useSQLiteContext();
  const form = useSetsForm(toSetsInput(sets));
  const [chosenIndex, setChosenIndex] = useState<number>();
  const [hasSaveFailed, setHasSaveFailed] = useState(false);
  const lastSaveTime = useRef(-Infinity);
  usePreventRemove(isSaving, () => {});

  const isPending = (index: number) => sets[index].completedAt === null;
  const currentIndex =
    chosenIndex !== undefined && isPending(chosenIndex)
      ? chosenIndex
      : sets.findIndex(({ completedAt }) => completedAt === null);

  // What is being saved was already read, so an edit made now would be lost.
  function editUnlessSaving(edit: () => void) {
    if (!isSaving) edit();
  }

  // The main button changes after each set, so a second tap would do what the next one says.
  function pressMainButton(action: () => void) {
    const timeSinceSave = performance.now() - lastSaveTime.current;
    if (!isSaving && timeSinceSave >= PAUSE_AFTER_SAVING) action();
  }

  function chooseSet(index: number) {
    setChosenIndex(index);
    setHasSaveFailed(false);
  }

  async function completeCurrentSet() {
    const isValid = await form.trigger([
      `sets.${currentIndex}.reps`,
      `sets.${currentIndex}.weight`,
    ]);
    if (!isValid) return;

    const { reps, weight } = setSchema.parse(form.getValues(`sets.${currentIndex}`));
    onSavingChange(true);
    setHasSaveFailed(false);
    try {
      await completeSet(database, { id: sets[currentIndex].id, reps, weight });
      await onSaved();
      lastSaveTime.current = performance.now();
    } catch {
      setHasSaveFailed(true);
    } finally {
      onSavingChange(false);
    }
  }

  return {
    form,
    currentIndex,
    hasSaveFailed,
    editUnlessSaving,
    pressMainButton,
    chooseSet,
    completeCurrentSet,
  };
}
