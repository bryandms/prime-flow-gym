import { zodResolver } from '@hookform/resolvers/zod';
import { createContext, use, useState } from 'react';
import { useForm } from 'react-hook-form';

import { setsSchema, type SetsInput, type SetsValues } from './sets-schema';

export const EMPTY_SET = { reps: '', weight: '' };

const ExerciseDraftContext = createContext<ReturnType<typeof useNewDraft> | null>(null);

export const ExerciseDraftProvider = ExerciseDraftContext.Provider;

export function useNewDraft(routineId: string) {
  const [name, setName] = useState('');
  const setsForm = useForm<SetsInput, unknown, SetsValues>({
    resolver: zodResolver(setsSchema),
    defaultValues: { weightUnit: 'kg', sets: [EMPTY_SET] },
  });
  return { routineId, name, setName, setsForm };
}

export function useExerciseDraft() {
  const draft = use(ExerciseDraftContext);
  if (!draft) throw new Error('The exercise draft is only available while adding an exercise.');
  return draft;
}
