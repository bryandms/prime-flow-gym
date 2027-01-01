import { z } from 'zod';

/** What the fields have, as text. */
export type TechniqueInput = z.input<typeof techniqueSchema>;

/** How to do an exercise. What is not written is null. */
export type Technique = z.output<typeof techniqueSchema>;

export const techniqueSchema = z.object({
  instructions: z.string().trim().transform(emptyToNull),
  videoUrl: z.string().trim().transform(emptyToNull),
  notes: z.string().trim().transform(emptyToNull),
});

export const EMPTY_TECHNIQUE: TechniqueInput = { instructions: '', videoUrl: '', notes: '' };

export function toTechniqueInput({ instructions, videoUrl, notes }: Technique): TechniqueInput {
  return { instructions: instructions ?? '', videoUrl: videoUrl ?? '', notes: notes ?? '' };
}

function emptyToNull(text: string) {
  return text || null;
}
