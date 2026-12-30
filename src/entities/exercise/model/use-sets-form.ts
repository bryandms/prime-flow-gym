import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { setsSchema, type SetsInput, type SetsValues } from './sets-schema';

export type SetsFormState = ReturnType<typeof useSetsForm>;

export function useSetsForm(defaultValues: SetsInput) {
  return useForm<SetsInput, unknown, SetsValues>({
    resolver: zodResolver(setsSchema),
    defaultValues,
  });
}
