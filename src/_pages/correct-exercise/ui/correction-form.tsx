import { usePreventRemove } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';

import { CardioFields, SetFields, SetTableHeader } from '@/entities/exercise';
import type { WorkoutExercise } from '@/entities/workout';
import { Button, ErrorMessage, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { saveCorrections } from '../api/save-corrections';
import type { CorrectionsValues } from '../model/corrections-schema';
import { useCorrectionForm } from '../model/use-correction-form';

type CorrectionFormProps = { exercise: WorkoutExercise; onSaved: () => void };

export function CorrectionForm({ exercise, onSaved }: CorrectionFormProps) {
  const database = useSQLiteContext();
  const { type } = exercise;
  const { form, loadedExercise, isSaving } = useCorrectionForm(exercise);
  const {
    control,
    formState: { errors, isSubmitted, isSubmitting },
    handleSubmit,
    setError,
    trigger,
  } = form;
  const disablePrevention = usePreventRemove(isSubmitting, () => {});

  async function saveAndLeave(corrected: CorrectionsValues) {
    try {
      await saveCorrections(database, { loaded: loadedExercise.current, corrected });
    } catch {
      setError('root', { message: 'No se pudo guardar el ejercicio. Inténtalo de nuevo.' });
      return;
    }
    disablePrevention();
    onSaved();
  }

  // What is being saved was already read, so an edit made now would be lost.
  function editUnlessSaving(edit: () => void) {
    if (isSaving) return;

    edit();
    // The error of the reps or the time can depend on the weight.
    if (isSubmitted) trigger('sets');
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
        {type === 'cardio' ? (
          <CardioFields control={control} onEdit={editUnlessSaving} />
        ) : (
          <>
            <SetTableHeader type={type} hasActions={false} />
            {exercise.sets.map((set, index) => (
              <SetFields
                key={set.id}
                control={control}
                type={type}
                index={index}
                showsUnit
                onEdit={editUnlessSaving}
              />
            ))}
          </>
        )}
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
