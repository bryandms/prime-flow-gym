import { z } from 'zod';

import { INCIDENT_REASONS } from '@/entities/workout';

export const NOTES_LIMIT = 500;

export const skipSchema = z.object({
  reason: z.enum(INCIDENT_REASONS, 'Elige un motivo.'),
  notes: z
    .string()
    .trim()
    .max(NOTES_LIMIT, `Escribe ${NOTES_LIMIT} caracteres como máximo.`)
    .transform((notes) => notes || null),
});
