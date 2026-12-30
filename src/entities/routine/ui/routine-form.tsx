import { zodResolver } from '@hookform/resolvers/zod';
import { usePreventRemove, useRouter } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Button, ErrorMessage, TextField, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { routineSchema, type RoutineValues } from '../model/routine-schema';

type RoutineFormProps = {
  savedValues?: RoutineValues;
  onSave: (values: RoutineValues) => Promise<void>;
  children?: ReactNode;
  /** Stays right above the button when the form scrolls. */
  footer?: ReactNode;
};

/** Saves the routine and returns to the previous screen. Without saved values, it is a new one. */
export function RoutineForm({ savedValues, onSave, children, footer }: RoutineFormProps) {
  const router = useRouter();
  const {
    control,
    formState: { errors, isSubmitting, isSubmitSuccessful },
    handleSubmit,
    reset,
    setError,
  } = useForm({
    resolver: zodResolver(routineSchema),
    defaultValues: savedValues ?? { name: '', isAvailable: true },
  });
  const isSaving = isSubmitting || isSubmitSuccessful;
  const disablePrevention = usePreventRemove(isSubmitting, () => {});

  // They change when a download ends. What is being saved was already read, so it waits.
  useEffect(() => {
    if (!savedValues || isSaving) return;
    reset(savedValues, { keepDirtyValues: true, keepErrors: true, keepIsSubmitted: true });
  }, [savedValues, isSaving, reset]);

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
      <ScrollView
        contentContainerStyle={styles.form}
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
      >
        <Controller
          control={control}
          name="name"
          render={({ field, fieldState }) => (
            <TextField
              label="Nombre"
              autoFocus={!savedValues}
              errorMessage={fieldState.error?.message}
              onBlur={field.onBlur}
              onChangeText={field.onChange}
              onSubmitEditing={() => {
                if (!isSaving) submit();
              }}
              returnKeyType="done"
              value={field.value}
            />
          )}
        />
        {savedValues && (
          <View style={styles.availability}>
            <Text style={styles.availabilityLabel}>Disponible para entrenar</Text>
            <Controller
              control={control}
              name="isAvailable"
              render={({ field }) => (
                <Switch
                  accessibilityLabel="Disponible para entrenar"
                  onValueChange={field.onChange}
                  thumbColor={field.value ? colors.textOnAccent : colors.text}
                  trackColor={{ false: colors.bar, true: colors.accent }}
                  value={field.value}
                />
              )}
            />
          </View>
        )}
        {children}
      </ScrollView>
      {errors.root && <ErrorMessage message={errors.root.message} style={styles.saveError} />}
      {footer}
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
  scroll: {
    flex: 1,
  },
  form: {
    gap: spacing.medium,
    paddingBottom: spacing.medium,
  },
  availability: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
  },
  availabilityLabel: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
  saveError: {
    marginBottom: spacing.medium,
    textAlign: 'center',
  },
});
