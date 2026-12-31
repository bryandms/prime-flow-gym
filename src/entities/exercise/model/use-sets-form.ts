import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';

import type { ExerciseType } from '@/shared/exercise-type';

import { createSetsSchema, type SetsInput, type SetsValues } from './sets-schema';

export type SetsFormState = ReturnType<typeof useSetsForm>;

export function useSetsForm(type: ExerciseType, defaultValues: SetsInput) {
  const resolver = useMemo(() => zodResolver(createSetsSchema(type)), [type]);
  return useForm<SetsInput, unknown, SetsValues>({ resolver, defaultValues });
}
