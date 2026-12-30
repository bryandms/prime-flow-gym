import { Redirect, usePreventRemove, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Controller, useFieldArray, useWatch } from 'react-hook-form';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SetTableHeader } from '@/entities/exercise';
import { Button, ErrorMessage, ScreenHeader, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { saveExercise } from '../api/save-exercise';
import { EMPTY_SET, useExerciseDraft } from '../model/exercise-draft';
import type { SetsValues } from '../model/sets-schema';
import { SetFields } from './set-fields';
import { WeightUnitSelector } from './weight-unit-selector';

export function NewSetsScreen() {
  const router = useRouter();
  const database = useSQLiteContext();
  const { routineId, routineName, name, setsForm } = useExerciseDraft();
  const {
    control,
    formState: { errors, isSubmitting, isSubmitSuccessful },
    getValues,
    handleSubmit,
    setError,
  } = setsForm;
  const { fields, append, remove } = useFieldArray({ control, name: 'sets' });
  const weightUnit = useWatch({ control, name: 'weightUnit' });
  const isSaving = isSubmitting || isSubmitSuccessful;
  const disablePrevention = usePreventRemove(isSubmitting, () => {});

  async function saveAndReturn(values: SetsValues) {
    try {
      await saveExercise(database, { routineId, name, ...values });
    } catch {
      setError('root', { message: 'No se pudo guardar el ejercicio. Inténtalo de nuevo.' });
      return;
    }
    disablePrevention();
    router.dismissTo({ pathname: '/routines/[id]', params: { id: routineId } });
  }

  // Only a link opens this screen without a name.
  if (name === '') {
    return (
      <Redirect href={{ pathname: '/routines/[id]/exercises/new', params: { id: routineId } }} />
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title={routineName} onBack={() => router.back()} />
      <KeyboardAvoidingView behavior="padding" style={styles.keyboardArea}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          style={styles.scroll}
        >
          <Text accessibilityRole="header" style={styles.title}>
            {name}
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
          onPress={handleSubmit(saveAndReturn)}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: spacing.extraLarge,
    paddingTop: spacing.small,
    paddingBottom: spacing.extraLarge,
    backgroundColor: colors.background,
  },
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
