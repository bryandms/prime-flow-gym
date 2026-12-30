import { usePreventRemove } from 'expo-router';
import { Controller, useFieldArray, useWatch } from 'react-hook-form';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text } from 'react-native';

import { Button, ErrorMessage, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { EMPTY_SET, type SetsValues } from '../model/sets-schema';
import type { SetsFormState } from '../model/use-sets-form';
import { SetFields } from './set-fields';
import { SetTableHeader } from './set-table';
import { WeightUnitSelector } from './weight-unit-selector';

type SetsFormProps = {
  exerciseName: string;
  form: SetsFormState;
  onSave: (values: SetsValues) => Promise<void>;
  onSaved: () => void;
};

export function SetsForm({ exerciseName, form, onSave, onSaved }: SetsFormProps) {
  const {
    control,
    formState: { errors, isSubmitting, isSubmitSuccessful },
    getValues,
    handleSubmit,
    setError,
  } = form;
  const { fields, append, remove } = useFieldArray({ control, name: 'sets' });
  const weightUnit = useWatch({ control, name: 'weightUnit' });
  const isSaving = isSubmitting || isSubmitSuccessful;
  const disablePrevention = usePreventRemove(isSubmitting, () => {});

  async function saveAndLeave(values: SetsValues) {
    try {
      await onSave(values);
    } catch {
      setError('root', { message: 'No se pudo guardar el ejercicio. Inténtalo de nuevo.' });
      return;
    }
    disablePrevention();
    onSaved();
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.keyboardArea}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
      >
        <Text accessibilityRole="header" style={styles.title}>
          {exerciseName}
        </Text>
        <Controller
          control={control}
          name="weightUnit"
          render={({ field }) => (
            <WeightUnitSelector value={field.value} onChange={field.onChange} />
          )}
        />
        <SetTableHeader weightLabel="Peso (opcional)" hasActions />
        {fields.map((field, index) => (
          <SetFields
            key={field.id}
            control={control}
            index={index}
            weightUnit={weightUnit}
            onRemove={() => remove(index)}
          />
        ))}
        {errors.sets?.root && <ErrorMessage message={errors.sets.root.message} />}
        <Button
          label="Agregar serie"
          icon="plus"
          variant="secondary"
          onPress={() => append(getValues('sets').at(-1) ?? EMPTY_SET)}
        />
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
});
