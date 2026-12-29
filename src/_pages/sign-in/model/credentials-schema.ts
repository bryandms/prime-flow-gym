import { z } from 'zod';

export const credentialsSchema = z.object({
  email: z
    .string()
    .trim()
    .pipe(
      z.email({
        error: ({ input }) => (input === '' ? 'Escribe tu correo.' : 'Escribe un correo válido.'),
      }),
    ),
  password: z.string().min(1, 'Escribe tu contraseña.'),
});

export type Credentials = z.infer<typeof credentialsSchema>;
