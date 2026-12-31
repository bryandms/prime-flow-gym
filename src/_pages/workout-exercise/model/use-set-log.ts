import { usePreventRemove } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';
import { useFieldArray } from 'react-hook-form';

import { setSchema, useSetsForm } from '@/entities/exercise';
import type { WorkoutExercise } from '@/entities/workout';

import { addSet } from '../api/add-set';
import { removeSet } from '../api/remove-set';
import { markSetAsNotDone, saveSet } from '../api/update-set';
import { toSetInput, toSetsInput } from './to-sets-input';

/** Longer than the time between the two taps of a double tap. */
const PAUSE_AFTER_SAVING = 500;

export type SetLogOptions = {
  isSaving: boolean;
  onSavingChange: (isSaving: boolean) => void;
  onSaved: () => Promise<void>;
};

/**
 * The form keeps what the user wrote in each pending set, also when they choose another one. A
 * completed set always opens with what was logged.
 */
export function useSetLog(
  { id: exerciseId, sets }: WorkoutExercise,
  { isSaving, onSavingChange, onSaved }: SetLogOptions,
) {
  const database = useSQLiteContext();
  const form = useSetsForm(toSetsInput(sets));
  const { append, remove } = useFieldArray({ control: form.control, name: 'sets' });
  const [chosenSetId, setChosenSetId] = useState<string>();
  const [hasSaveFailed, setHasSaveFailed] = useState(false);
  const lastSaveTime = useRef(-Infinity);
  usePreventRemove(isSaving, () => {});

  const chosenIndex = sets.findIndex(({ id }) => id === chosenSetId);
  const currentIndex =
    chosenIndex === -1 ? sets.findIndex(({ completedAt }) => completedAt === null) : chosenIndex;

  // What is being saved was already read, so an edit made now would be lost.
  function editUnlessSaving(edit: () => void) {
    if (!isSaving) edit();
  }

  // The buttons change after each save, so a second tap would do what the next one says.
  function pressButton(action: () => void) {
    const timeSinceSave = performance.now() - lastSaveTime.current;
    if (!isSaving && timeSinceSave >= PAUSE_AFTER_SAVING) action();
  }

  function chooseSet(index: number) {
    const { id, completedAt } = sets[index];
    const isAnotherSet = index !== currentIndex;
    if (isAnotherSet && completedAt !== null) showLoggedValues(index);
    setChosenSetId(id);
    setHasSaveFailed(false);
  }

  function showLoggedValues(index: number) {
    form.setValue(`sets.${index}`, toSetInput(sets[index]));
    form.clearErrors(`sets.${index}`);
  }

  async function saveCurrentSet() {
    const isValid = await form.trigger([
      `sets.${currentIndex}.reps`,
      `sets.${currentIndex}.weight`,
    ]);
    if (!isValid) return;

    const { reps, weight } = setSchema.parse(form.getValues(`sets.${currentIndex}`));
    await runSave(async () => {
      await saveSet(database, { id: sets[currentIndex].id, reps, weight });
      await onSaved();
      setChosenSetId(undefined);
    });
  }

  /** It stays open with the values that were in its fields. */
  function markCurrentSetAsNotDone() {
    return runSave(async () => {
      await markSetAsNotDone(database, sets[currentIndex].id);
      await onSaved();
    });
  }

  /** The new set becomes the open one. */
  function addExtraSet() {
    return runSave(async () => {
      const id = await addSet(database, exerciseId);
      append(toSetInput(sets[sets.length - 1]));
      await onSaved();
      setChosenSetId(id);
    });
  }

  function removeCurrentSet() {
    return runSave(async () => {
      await removeSet(database, sets[currentIndex].id);
      await onSaved();
      remove(currentIndex);
      setChosenSetId(undefined);
    });
  }

  async function runSave(save: () => Promise<void>) {
    onSavingChange(true);
    setHasSaveFailed(false);
    try {
      await save();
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
    pressButton,
    chooseSet,
    saveCurrentSet,
    markCurrentSetAsNotDone,
    addExtraSet,
    removeCurrentSet,
  };
}
