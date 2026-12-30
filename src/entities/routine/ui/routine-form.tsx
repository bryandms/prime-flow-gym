import { zodResolver } from '@hookform/resolvers/zod';
import { usePreventRemove, useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, ErrorMessage, colors, fonts, fontSizes, radii, spacing } from '@/shared/ui';

import { routineSchema, type RoutineValues } from '../model/routine-schema';

type RoutineFormProps = {
  savedValues?: RoutineValues;
  onSave: (values: RoutineValues) => Promise<void>;
};

/** Saves the routine and returns to the previous screen. Without saved values, it is a new one. */
export function RoutineForm({ savedValues, onSave }: RoutineFormProps) {
  const router = useRouter();
  const {
    control,
    formState: { errors, isSubmitting, isSubmitSuccessful },
    handleSubmit,
    setError,
  } = useForm({
    resolver: zodResolver(routineSchema),
    defaultValues: savedValues ?? { name: '' },
  });
  const isSaving = isSubmitting || isSubmitSuccessful;
  const disablePrevention = usePreventRemove(isSubmitting, () => {});

  async function saveAndReturn(values: RoutineValues) {
    try {
      await onSave(values);
    } catch {
      setError('root', { message: 'No se pudo guardar la rutina. Inténtalo de nuevo.' });
      return;
    }
    disablePrevention();
    router.back();
  }

  const submit = handleSubmit(saveAndReturn);

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.content}>
      <View style={styles.form}>
        <Text style={styles.label}>Nombre</Text>
        <Controller
          control={control}
          name="name"
          render={({ field, fieldState }) => (
            <>
              <TextInput
                accessibilityLabel="Nombre"
                autoFocus={!savedValues}
                onBlur={field.onBlur}
                onChangeText={field.onChange}
                onSubmitEditing={() => {
                  if (!isSaving) submit();
                }}
                returnKeyType="done"
                style={[styles.input, fieldState.error && styles.inputWithError]}
                value={field.value}
              />
              {fieldState.error && (
                <ErrorMessage message={fieldState.error.message} style={styles.fieldError} />
              )}
            </>
          )}
        />
      </View>
      {errors.root && <ErrorMessage message={errors.root.message} style={styles.saveError} />}
      <Button
        label={isSaving ? 'Guardando…' : 'Guardar rutina'}
        isLoading={isSaving}
        onPress={submit}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
  },
  form: {
    flex: 1,
  },
  label: {
    marginBottom: spacing.extraSmall,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    fontWeight: '700',
  },
  input: {
    minHeight: 56,
    paddingHorizontal: spacing.large,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.small,
    backgroundColor: colors.surface,
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.input,
    fontWeight: '700',
  },
  inputWithError: {
    borderColor: colors.error,
  },
  fieldError: {
    marginTop: spacing.extraSmall,
  },
  saveError: {
    marginBottom: spacing.medium,
    textAlign: 'center',
  },
});
