import { useController, useFormContext } from 'react-hook-form';

import { TextField } from '@/shared/ui';

import type { TechniqueInput } from '../model/technique-schema';

/** Goes inside the provider of a form that has the technique, alone or with other fields. */
export function TechniqueFields() {
  const { control } = useFormContext<TechniqueInput>();
  const instructions = useController({ control, name: 'instructions' });
  const videoUrl = useController({ control, name: 'videoUrl' });
  const notes = useController({ control, name: 'notes' });

  return (
    <>
      <TextField
        label="Instrucciones (opcional)"
        errorMessage={instructions.fieldState.error?.message}
        multiline
        onBlur={instructions.field.onBlur}
        onChangeText={instructions.field.onChange}
        value={instructions.field.value}
      />
      <TextField
        label="Enlace del video (opcional)"
        errorMessage={videoUrl.fieldState.error?.message}
        autoCapitalize="none"
        autoCorrect={false}
        hasBodyText
        keyboardType="url"
        onBlur={videoUrl.field.onBlur}
        onChangeText={videoUrl.field.onChange}
        value={videoUrl.field.value}
      />
      <TextField
        label="Notas (opcional)"
        errorMessage={notes.fieldState.error?.message}
        multiline
        onBlur={notes.field.onBlur}
        onChangeText={notes.field.onChange}
        value={notes.field.value}
      />
    </>
  );
}
