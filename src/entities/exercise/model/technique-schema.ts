import { z } from 'zod';

/** The same that Supabase accepts, so a saved link can always be uploaded and opened. */
const WEB_LINK = /^https?:\/\/\S+$/i;

/** What the fields have, as text. */
export type TechniqueInput = z.input<typeof techniqueSchema>;

/** How to do an exercise. What is not written is null. */
export type Technique = z.output<typeof techniqueSchema>;

export const techniqueSchema = z.object({
  instructions: z.string().trim().transform(emptyToNull),
  videoUrl: z
    .string()
    .trim()
    .refine(
      (link) => link === '' || WEB_LINK.test(link),
      'Escribe un enlace que empiece por https://.',
    )
    .transform(emptyToNull),
  notes: z.string().trim().transform(emptyToNull),
});

export const EMPTY_TECHNIQUE: TechniqueInput = { instructions: '', videoUrl: '', notes: '' };

export function toTechniqueInput({ instructions, videoUrl, notes }: Technique): TechniqueInput {
  return { instructions: instructions ?? '', videoUrl: videoUrl ?? '', notes: notes ?? '' };
}

function emptyToNull(text: string) {
  return text || null;
}
