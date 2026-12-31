import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo, useRef } from 'react';
import { useForm } from 'react-hook-form';

import type { SetsInput } from '@/entities/exercise';
import type { WorkoutExercise } from '@/entities/workout';

import { createCorrectionsSchema, type CorrectionsValues } from './corrections-schema';
import { toCorrectionsInput } from './to-corrections-input';

/**
 * The form with what was done in each set. When it changes on another device, the fields that the
 * user did not write show the changes. `loadedExercise` is the version that the form changes.
 */
export function useCorrectionForm(exercise: WorkoutExercise) {
  const resolver = useMemo(
    () => zodResolver(createCorrectionsSchema(exercise.type)),
    [exercise.type],
  );
  const form = useForm<SetsInput, unknown, CorrectionsValues>({
    resolver,
    defaultValues: toCorrectionsInput(exercise),
  });
  const loadedExercise = useRef(exercise);
  const { getValues, setValue, trigger } = form;
  const { isSubmitted, isSubmitting, isSubmitSuccessful } = form.formState;
  const isSaving = isSubmitting || isSubmitSuccessful;

  useEffect(() => {
    // What is being saved was already read, so the changes wait.
    if (isSaving || loadedExercise.current === exercise) return;

    const previous = toCorrectionsInput(loadedExercise.current);
    toCorrectionsInput(exercise).sets.forEach((incomingSet, index) => {
      for (const field of ['reps', 'duration', 'weight'] as const) {
        const name = `sets.${index}.${field}` as const;
        const isWritten = getValues(name) !== previous.sets[index][field];
        if (!isWritten) setValue(name, incomingSet[field]);
      }
    });
    loadedExercise.current = exercise;
    if (isSubmitted) trigger('sets');
  }, [exercise, isSaving, isSubmitted, getValues, setValue, trigger]);

  return { form, loadedExercise, isSaving };
}
