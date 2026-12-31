import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';

import { createSetsSchema, type SetSchema, type SetsInput, type SetsValues } from './sets-schema';

export type SetsFormState = ReturnType<typeof useSetsForm>;

export function useSetsForm(setSchema: SetSchema, defaultValues: SetsInput) {
  const resolver = useMemo(() => zodResolver(createSetsSchema(setSchema)), [setSchema]);
  return useForm<SetsInput, unknown, SetsValues>({ resolver, defaultValues });
}
