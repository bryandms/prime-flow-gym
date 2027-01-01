import { usePreventRemove } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useFieldArray, useWatch } from 'react-hook-form';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { ExerciseType } from '@/shared/exercise-type';
import { Button, ErrorMessage, Snackbar, colors, fonts, fontSizes, spacing } from '@/shared/ui';
import type { WeightUnit } from '@/shared/weight';

import { tidyDuration } from '../model/duration-text';
import { EMPTY_SET, type SetsInput, type SetsValues } from '../model/sets-schema';
import type { SetsFormState } from '../model/use-sets-form';
import { CardioFields } from './cardio-fields';
import { RestField } from './rest-field';
import { SetFields } from './set-fields';
import { SetTableHeader } from './set-table';
import { WeightUnitSelector } from './weight-unit-selector';

type SetsFormProps = {
  exerciseName: string;
  type: ExerciseType;
  form: SetsFormState;
  /** Ignores the save button while the screen does something else with the exercise. */
  isLocked?: boolean;
  /** Changes when the sets are replaced from outside, which closes the pending undo. */
  version?: number;
  /** Goes under the name of the exercise. */
  children?: ReactNode;
  onSave: (values: SetsValues) => Promise<void>;
  onSaved: () => void;
};

type RemovedSet = {
  fieldId: string;
  index: number;
  values: SetsInput['sets'][number];
  version: number;
};

export function SetsForm({
  exerciseName,
  type,
  form,
  isLocked = false,
  version = 0,
  children,
  onSave,
  onSaved,
}: SetsFormProps) {
  const {
    control,
    formState: { errors, isSubmitted, isSubmitting, isSubmitSuccessful },
    getValues,
    handleSubmit,
    setError,
    setValue,
  } = form;
  const { fields, append, insert, remove } = useFieldArray({ control, name: 'sets' });
  const weightUnits = useWatch({
    control,
    name: 'sets',
    compute: (sets) => sets.map(({ weightUnit }) => weightUnit),
  });
  const [unitWithoutSets, setUnitWithoutSets] = useState(EMPTY_SET.weightUnit);
  const [firstUnit = unitWithoutSets, ...otherUnits] = weightUnits;
  const hasSameUnit = otherUnits.every((unit) => unit === firstUnit);
  const [removedSet, setRemovedSet] = useState<RemovedSet>();
  const canRestoreSet = removedSet?.version === version;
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

  function saveUnlessLocked() {
    if (!isLocked) handleSubmit(saveAndLeave)();
  }

  // What is being saved was already read, so an edit made now would be lost.
  function editUnlessSaving(edit: () => void) {
    if (!isSaving) edit();
  }

  function chooseUnit(unit: WeightUnit) {
    setUnitWithoutSets(unit);
    getValues('sets').forEach((_set, index) => setValue(`sets.${index}.weightUnit`, unit));
    // The set that can still be restored returns in the same unit as the others.
    setRemovedSet(
      (removed) => removed && { ...removed, values: { ...removed.values, weightUnit: unit } },
    );
  }

  function addSet() {
    const emptySet = { ...EMPTY_SET, weightUnit: unitWithoutSets };
    const { reps, duration, isToFailure, weight, weightUnit } =
      getValues('sets').at(-1) ?? emptySet;
    append({ reps, duration: tidyDuration(duration), isToFailure, weight, weightUnit });
  }

  function removeSet(index: number) {
    const values = getValues(`sets.${index}`);
    setRemovedSet({ fieldId: fields[index].id, index, values, version });
    setUnitWithoutSets(values.weightUnit);
    remove(index);
  }

  function restoreSet({ index, values }: RemovedSet) {
    insert(index, values);
    setRemovedSet(undefined);
  }

  function equalizeSets() {
    const [{ reps, duration, isToFailure, weight, weightUnit }, ...otherSets] = getValues('sets');
    otherSets.forEach((_set, index) => {
      // Before the reps and the time, because whether they are valid depends on it.
      setValue(`sets.${index + 1}.isToFailure`, isToFailure);
      setValue(`sets.${index + 1}.reps`, reps, { shouldValidate: isSubmitted });
      setValue(`sets.${index + 1}.duration`, tidyDuration(duration), {
        shouldValidate: isSubmitted,
      });
      setValue(`sets.${index + 1}.weight`, weight, { shouldValidate: isSubmitted });
      setValue(`sets.${index + 1}.weightUnit`, weightUnit);
    });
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
        {children}
        {type === 'cardio' ? (
          <CardioFields control={control} onEdit={editUnlessSaving} />
        ) : (
          <>
            <WeightUnitSelector
              value={hasSameUnit ? firstUnit : undefined}
              onChange={(unit) => editUnlessSaving(() => chooseUnit(unit))}
            />
            <SetTableHeader type={type} />
            {fields.map((field, index) => (
              <SetFields
                key={field.id}
                control={control}
                type={type}
                index={index}
                showsUnit={!hasSameUnit}
                canBeToFailure
                onEdit={editUnlessSaving}
                onRemove={() => editUnlessSaving(() => removeSet(index))}
              />
            ))}
            {errors.sets?.root && <ErrorMessage message={errors.sets.root.message} />}
            <View style={styles.setActions}>
              <View style={styles.setAction}>
                <Button
                  label="Agregar serie"
                  icon="plus"
                  variant="secondary"
                  onPress={() => editUnlessSaving(addSet)}
                />
              </View>
              {fields.length > 1 && (
                <View style={styles.setAction}>
                  <Button
                    label="Igualar todas"
                    variant="secondary"
                    onPress={() => editUnlessSaving(equalizeSets)}
                  />
                </View>
              )}
            </View>
          </>
        )}
        <RestField control={control} onEdit={editUnlessSaving} />
      </ScrollView>
      {errors.root && <ErrorMessage message={errors.root.message} style={styles.saveError} />}
      {canRestoreSet && (
        <Snackbar
          key={removedSet.fieldId}
          message={`Serie ${removedSet.index + 1} quitada`}
          actionLabel="Deshacer"
          isTimed={!isSaving}
          onAction={() => editUnlessSaving(() => restoreSet(removedSet))}
          onTimeout={() => setRemovedSet(undefined)}
        />
      )}
      <Button
        label={isSaving ? 'Guardando…' : 'Listo'}
        isLoading={isSaving}
        onPress={saveUnlessLocked}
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
  setActions: {
    flexDirection: 'row',
    gap: spacing.small,
  },
  setAction: {
    flex: 1,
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
