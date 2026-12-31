import { zodResolver } from '@hookform/resolvers/zod';
import { useSQLiteContext } from 'expo-sqlite';
import { Controller, useForm } from 'react-hook-form';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import type { WorkoutExercise } from '@/entities/workout';
import {
  BottomPanel,
  Button,
  ErrorMessage,
  TextField,
  colors,
  fonts,
  fontSizes,
  spacing,
} from '@/shared/ui';

import { skipExercise } from '../api/skip-exercise';
import { NOTES_LIMIT, skipSchema } from '../model/skip-schema';
import { ReasonOptions } from './reason-options';

type SkipPanelProps = {
  exercise: WorkoutExercise;
  onSkipped: () => void;
  onCancel: () => void;
};

export function SkipPanel({ exercise: { id, name }, onSkipped, onCancel }: SkipPanelProps) {
  const database = useSQLiteContext();
  const {
    control,
    formState: { errors, isSubmitting },
    handleSubmit,
    setError,
  } = useForm({ resolver: zodResolver(skipSchema), defaultValues: { notes: '' } });

  const skip = handleSubmit(async (incident) => {
    try {
      await skipExercise(database, { id, ...incident });
    } catch {
      setError('root', { message: 'No se pudo omitir el ejercicio. Inténtalo de nuevo.' });
      return;
    }
    onSkipped();
  });

  function cancelUnlessSaving() {
    if (!isSubmitting) onCancel();
  }

  return (
    <BottomPanel title={`Omitir ${name}`} onClose={cancelUnlessSaving}>
      <ScrollView
        contentContainerStyle={styles.fields}
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
      >
        <Text style={styles.message}>Quedará en el entrenamiento con su motivo.</Text>
        <Controller
          control={control}
          name="reason"
          render={({ field, fieldState }) => (
            <View>
              <ReasonOptions value={field.value} onChange={field.onChange} />
              {fieldState.error && <ErrorMessage message={fieldState.error.message} />}
            </View>
          )}
        />
        <Controller
          control={control}
          name="notes"
          render={({ field, fieldState }) => (
            <TextField
              label="Observaciones (opcional)"
              errorMessage={fieldState.error?.message}
              maxLength={NOTES_LIMIT}
              multiline
              onBlur={field.onBlur}
              onChangeText={field.onChange}
              value={field.value}
            />
          )}
        />
      </ScrollView>
      {errors.root && <ErrorMessage message={errors.root.message} />}
      <Button label="Omitir ejercicio" isLoading={isSubmitting} onPress={skip} />
      <Button label="Cancelar" variant="plain" onPress={cancelUnlessSaving} />
    </BottomPanel>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
  },
  fields: {
    gap: spacing.large,
  },
  message: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
});
