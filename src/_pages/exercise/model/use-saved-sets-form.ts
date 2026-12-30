import { useEffect, useRef, useState } from 'react';

import { useSetsForm } from '@/entities/exercise';

import type { SavedExercise } from '../api/find-exercise';
import { mergeSets } from './merge-sets';
import { toSetsInput } from './to-sets-input';

/**
 * The form with the saved sets. When they change on another device, it shows the changes without
 * losing what the user wrote. `loadedExercise` is the version that the form changes,
 * and `version` is how many times the form was replaced.
 */
export function useSavedSetsForm(exercise: SavedExercise) {
  const form = useSetsForm(toSetsInput(exercise));
  const loadedExercise = useRef(exercise);
  const [version, setVersion] = useState(0);
  const { getValues, reset, trigger } = form;
  const { isSubmitted, isSubmitting, isSubmitSuccessful } = form.formState;
  const isSaving = isSubmitting || isSubmitSuccessful;

  useEffect(() => {
    // What is being saved was already read, so the changes wait.
    if (isSaving) return;

    const previous = toSetsInput(loadedExercise.current);
    const incoming = toSetsInput(exercise);
    loadedExercise.current = exercise;
    // Showing the same values again would close the keyboard.
    if (JSON.stringify(previous) === JSON.stringify(incoming)) return;

    reset(mergeSets({ previous, written: getValues(), incoming }), { keepIsSubmitted: true });
    setVersion((current) => current + 1);
    if (isSubmitted) trigger();
  }, [exercise, isSaving, isSubmitted, getValues, reset, trigger]);

  return { form, loadedExercise, version };
}
