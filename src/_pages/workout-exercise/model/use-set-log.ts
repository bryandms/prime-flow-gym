import { usePreventRemove } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';
import { useFieldArray } from 'react-hook-form';

import {
  MAX_DURATION,
  doneSetSchemas,
  findResultField,
  plannedSetSchemas,
  useSetsForm,
} from '@/entities/exercise';
import type { WorkoutExercise } from '@/entities/workout';
import type { TimedSet } from '@/features/stopwatch';
import { usePressPause } from '@/shared/ui';
import type { WeightUnit } from '@/shared/weight';

import { addSet } from '../api/add-set';
import { removeSet } from '../api/remove-set';
import { resumeExercise } from '../api/resume-exercise';
import { saveChosenUnit } from '../api/save-chosen-unit';
import { markSetAsNotDone, saveSet } from '../api/update-set';
import {
  changeUnit,
  hasOwnWeight,
  toExtraSetInput,
  toLoggedSetInput,
  toPendingSetInput,
  toSetsInput,
} from './to-sets-input';

/** What can fail. Correcting a set, marking it as not done or choosing its unit also saves it. */
type SetAction = 'save' | 'add' | 'remove' | 'resume';

export type SetLogOptions = {
  isSaving: boolean;
  onSavingChange: (isSaving: boolean) => void;
  onSaved: () => Promise<unknown>;
};

type SetLogEvents = SetLogOptions & {
  /** Runs before `onSaved`, only when the set was pending. */
  onCompleted: (setId: string) => Promise<void>;
  /** Starts the stopwatch and loads the workout. Returns whether it started. */
  onStarted: (timedSet: TimedSet) => Promise<boolean>;
};

/**
 * The form keeps what the user wrote in each pending set, also when they choose another one. A
 * completed set always opens with what was logged.
 */
export function useSetLog(
  exercise: WorkoutExercise,
  { isSaving, onSavingChange, onSaved, onCompleted, onStarted }: SetLogEvents,
) {
  const { id: exerciseId, type, sets, chosenUnit } = exercise;
  const database = useSQLiteContext();
  const form = useSetsForm(doneSetSchemas[type], toSetsInput(exercise));
  const { append, remove } = useFieldArray({ control: form.control, name: 'sets' });
  // The ids of the sets whose weight is not the planned one, even if it is the same number.
  const writtenWeights = useRef(new Set<string>());
  const [chosenSetId, setChosenSetId] = useState<string>();
  const [failedAction, setFailedAction] = useState<SetAction>();
  const { pausePresses, pressUnlessPaused } = usePressPause();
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
    if (!isSaving) pressUnlessPaused(action);
  }

  function chooseSet(index: number) {
    const { id, completedAt } = sets[index];
    const isAnotherSet = index !== currentIndex;
    if (isAnotherSet && completedAt !== null) showLoggedValues(index);
    setChosenSetId(id);
    setFailedAction(undefined);
  }

  /** An empty field lets the planned weight return. */
  function markWeight(setId: string, isWritten: boolean) {
    if (isWritten) writtenWeights.current.add(setId);
    else writtenWeights.current.delete(setId);
  }

  function showLoggedValues(index: number) {
    form.setValue(`sets.${index}`, toLoggedSetInput(sets[index]));
    form.clearErrors(`sets.${index}`);
  }

  function showPlannedWeight(index: number) {
    const { weight, weightUnit } = toPendingSetInput(sets[index], chosenUnit);
    form.setValue(`sets.${index}.weight`, weight);
    form.setValue(`sets.${index}.weightUnit`, weightUnit);
    form.clearErrors(`sets.${index}.weight`);
  }

  /** For every pending set. The buttons stay the same, so they can be pressed at once. */
  function chooseUnit(unit: WeightUnit) {
    return runAction('save', async () => {
      await saveChosenUnit(database, { workoutExerciseId: exerciseId, unit });
      sets.forEach((set, index) => {
        if (set.completedAt !== null) return;
        const input = form.getValues(`sets.${index}`);
        const isWeightWritten = writtenWeights.current.has(set.id);
        form.setValue(`sets.${index}`, changeUnit(input, { set, unit, isWeightWritten }));
      });
      await onSaved();
    });
  }

  /** The set with the values of its fields, or nothing if they are not valid. */
  async function readCurrentSet() {
    const isValid = await form.trigger([
      `sets.${currentIndex}.${findResultField(type)}`,
      `sets.${currentIndex}.weight`,
    ]);
    if (!isValid) return;

    const { reps, duration, weight, weightUnit } = doneSetSchemas[type].parse(
      form.getValues(`sets.${currentIndex}`),
    );
    return { id: sets[currentIndex].id, reps, duration, weight, weightUnit };
  }

  async function saveCurrentSet() {
    const set = await readCurrentSet();
    if (!set) return;

    const { completedAt } = sets[currentIndex];
    await runSave('save', async () => {
      await saveSet(database, set);
      if (completedAt === null) await onCompleted(set.id);
      await onSaved();
      setChosenSetId(undefined);
    });
  }

  /** To failure there is no target, so what its time field has does not matter. */
  async function readTimedSet(): Promise<TimedSet | undefined> {
    const { id, isToFailure } = sets[currentIndex];
    const isValid = await form.trigger([
      `sets.${currentIndex}.weight`,
      ...(isToFailure ? [] : [`sets.${currentIndex}.duration` as const]),
    ]);
    if (!isValid) return;

    const { duration, weight } = plannedSetSchemas[type].parse(
      form.getValues(`sets.${currentIndex}`),
    );
    return { setId: id, target: duration ?? MAX_DURATION, weight };
  }

  async function startCurrentSet() {
    const timedSet = await readTimedSet();
    if (!timedSet) return;

    onSavingChange(true);
    const hasStarted = await onStarted(timedSet);
    if (hasStarted) setChosenSetId(undefined);
    onSavingChange(false);
  }

  /**
   * It stays open with the values that were in its fields, except a weight in another unit than the
   * one of the pending sets.
   */
  function markCurrentSetAsNotDone() {
    return runSave('save', async () => {
      const set = sets[currentIndex];
      await markSetAsNotDone(database, set.id);
      if (chosenUnit !== null && set.weightUnit !== chosenUnit) showPlannedWeight(currentIndex);
      markWeight(set.id, hasOwnWeight(form.getValues(`sets.${currentIndex}`), set));
      await onSaved();
    });
  }

  /** The new set becomes the open one. */
  function addExtraSet() {
    return runSave('add', async () => {
      const id = await addSet(database, exerciseId);
      append(toExtraSetInput(exercise));
      await onSaved();
      setChosenSetId(id);
    });
  }

  function removeCurrentSet() {
    return runSave('remove', async () => {
      await removeSet(database, sets[currentIndex].id);
      await onSaved();
      remove(currentIndex);
      setChosenSetId(undefined);
    });
  }

  /** For a skipped exercise. Its pending sets can be logged again. */
  function resume() {
    return runSave('resume', async () => {
      await resumeExercise(database, exerciseId);
      await onSaved();
    });
  }

  function runSave(action: SetAction, save: () => Promise<void>) {
    return runAction(action, async () => {
      await save();
      pausePresses();
    });
  }

  async function runAction(action: SetAction, run: () => Promise<void>) {
    onSavingChange(true);
    setFailedAction(undefined);
    try {
      await run();
    } catch {
      setFailedAction(action);
    } finally {
      onSavingChange(false);
    }
  }

  return {
    form,
    currentIndex,
    /** False when the open set is only the next pending one. */
    isSetChosen: chosenIndex !== -1,
    failedAction,
    editUnlessSaving,
    pressButton,
    /** For a button that another one replaces without saving a set. */
    pausePresses,
    chooseSet,
    chooseUnit,
    /** Runs when the user writes the weight of the open set, or changes it with − and +. */
    onWeightWritten: (weight: string) => markWeight(sets[currentIndex].id, weight !== ''),
    saveCurrentSet,
    startCurrentSet,
    markCurrentSetAsNotDone,
    addExtraSet,
    removeCurrentSet,
    resume,
  };
}
