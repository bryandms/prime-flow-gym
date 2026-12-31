import { useEffect, useRef, useState } from 'react';
import { useWatch } from 'react-hook-form';

import { plannedSetSchemas, useSetsForm } from '@/entities/exercise';

import type { SavedExercise } from '../api/find-exercise';
import { hidesSavedWeights, listWeights, mergeSets } from './merge-sets';
import { toSetsInput } from './to-sets-input';

/**
 * The form with the saved sets. When they change on another device, it shows the changes without
 * losing what the user wrote. `loadedExercise` is the version that the form changes,
 * and `version` is how many times the form was replaced.
 */
export function useSavedSetsForm(exercise: SavedExercise) {
  const form = useSetsForm(plannedSetSchemas[exercise.type], toSetsInput(exercise));
  const loadedExercise = useRef(exercise);
  const unwrittenWeights = useRef(listWeights(toSetsInput(exercise)));
  const [version, setVersion] = useState(0);
  const { control, getValues, reset, trigger } = form;
  const { isSubmitted, isSubmitting, isSubmitSuccessful } = form.formState;
  const isSaving = isSubmitting || isSubmitSuccessful;
  const weightUnits = useWatch({
    control,
    name: 'sets',
    compute: (sets) => sets.map(({ weightUnit }) => weightUnit),
  });

  // Also after choosing another unit: the weights of the other device may be hidden until then.
  useEffect(() => {
    // What is being saved was already read, so the changes wait.
    if (isSaving) return;

    const previous = toSetsInput(loadedExercise.current);
    const incoming = toSetsInput(exercise);
    const shown = getValues();
    loadedExercise.current = exercise;
    const hasChanged = JSON.stringify(previous) !== JSON.stringify(incoming);
    const hidesWeights = hidesSavedWeights(shown, {
      saved: incoming,
      unwrittenWeights: unwrittenWeights.current,
    });
    // Showing the same values again would close the keyboard.
    if (!hasChanged && !hidesWeights) return;

    const merged = mergeSets({
      previous,
      shown,
      unwrittenWeights: unwrittenWeights.current,
      incoming,
    });
    unwrittenWeights.current = merged.unwrittenWeights;
    reset(merged.values, { keepIsSubmitted: true });
    setVersion((current) => current + 1);
    if (isSubmitted) trigger();
  }, [exercise, weightUnits, isSaving, isSubmitted, getValues, reset, trigger]);

  return { form, loadedExercise, version };
}
