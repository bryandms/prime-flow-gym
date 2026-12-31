import { zodResolver } from '@hookform/resolvers/zod';
import { usePreventRemove } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useForm } from 'react-hook-form';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SetFields, SetTableHeader, type SetsInput } from '@/entities/exercise';
import type { WorkoutExercise } from '@/entities/workout';
import { Button, ErrorMessage, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { saveCorrections } from '../api/save-corrections';
import { correctionsSchema, type CorrectionsValues } from '../model/corrections-schema';
import { toCorrectionsInput } from '../model/to-corrections-input';

type CorrectionFormProps = { exercise: WorkoutExercise; onSaved: () => void };

export function CorrectionForm({ exercise, onSaved }: CorrectionFormProps) {
  const database = useSQLiteContext();
  const {
    control,
    formState: { errors, isSubmitting, isSubmitSuccessful },
    handleSubmit,
    setError,
  } = useForm<SetsInput, unknown, CorrectionsValues>({
    resolver: zodResolver(correctionsSchema),
    defaultValues: toCorrectionsInput(exercise),
  });

  const isSaving = isSubmitting || isSubmitSuccessful;
  const disablePrevention = usePreventRemove(isSubmitting, () => {});

  async function saveAndLeave(corrected: CorrectionsValues) {
    try {
      await saveCorrections(database, { loaded: exercise, corrected });
    } catch {
      setError('root', { message: 'No se pudo guardar el ejercicio. Inténtalo de nuevo.' });
      return;
    }
    disablePrevention();
    onSaved();
  }

  // What is being saved was already read, so an edit made now would be lost.
  function editUnlessSaving(edit: () => void) {
    if (!isSaving) edit();
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.keyboardArea}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
      >
        <View>
          <Text accessibilityRole="header" style={styles.title}>
            {exercise.name}
          </Text>
          <Text style={styles.hint}>Deja vacías las series que no hiciste.</Text>
        </View>
        <SetTableHeader hasActions={false} />
        {exercise.sets.map((set, index) => (
          <SetFields
            key={set.id}
            control={control}
            index={index}
            showsUnit
            onEdit={editUnlessSaving}
          />
        ))}
      </ScrollView>
      {errors.root && <ErrorMessage message={errors.root.message} style={styles.saveError} />}
      <Button
        label={isSaving ? 'Guardando…' : 'Listo'}
        isLoading={isSaving}
        onPress={handleSubmit(saveAndLeave)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  keyboardArea: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  content: {
    gap: spacing.medium,
    paddingBottom: spacing.medium,
  },
  saveError: {
    marginBottom: spacing.medium,
    textAlign: 'center',
  },
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
  hint: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
});
