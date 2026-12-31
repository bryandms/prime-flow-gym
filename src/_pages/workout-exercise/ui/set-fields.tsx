import { useController, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import type { SetsFormState } from '@/entities/exercise';
import { ErrorMessage, spacing } from '@/shared/ui';

import { stepReps, stepWeight } from '../model/step-values';
import { NumberField } from './number-field';

const WEIGHT_STEP = 2.5;

type SetFieldsProps = {
  form: SetsFormState;
  index: number;
  /** Runs the change of a field, or ignores it when the sets cannot change. */
  onEdit: (edit: () => void) => void;
  /** Runs a press of − or +, or ignores it when it is the second tap on what was in its place. */
  onPressStep: (step: () => void) => void;
};

export function SetFields({
  form: { control, setValue },
  index,
  onEdit,
  onPressStep,
}: SetFieldsProps) {
  const reps = useController({ control, name: `sets.${index}.reps` });
  const weight = useController({ control, name: `sets.${index}.weight` });
  const weightUnit = useWatch({ control, name: `sets.${index}.weightUnit` });

  const repsError = reps.fieldState.error;
  const weightError = weight.fieldState.error;

  function changeReps(text: string) {
    onEdit(() => setValue(`sets.${index}.reps`, text, { shouldValidate: repsError !== undefined }));
  }

  function changeWeight(text: string) {
    onEdit(() =>
      setValue(`sets.${index}.weight`, text, { shouldValidate: weightError !== undefined }),
    );
  }

  return (
    <View style={styles.content}>
      <View style={styles.fields}>
        <View style={styles.weight}>
          <NumberField
            accessibilityLabel={`Peso en ${weightUnit}, toca para escribir`}
            keyboardType="decimal-pad"
            hasError={weightError !== undefined}
            onChangeText={changeWeight}
            onDecrease={() =>
              onPressStep(() => changeWeight(stepWeight(weight.field.value, -WEIGHT_STEP)))
            }
            onIncrease={() =>
              onPressStep(() => changeWeight(stepWeight(weight.field.value, WEIGHT_STEP)))
            }
            unit={weightUnit}
            value={weight.field.value}
          />
        </View>
        <View style={styles.reps}>
          <NumberField
            accessibilityLabel="Repeticiones, toca para escribir"
            keyboardType="number-pad"
            hasError={repsError !== undefined}
            onChangeText={changeReps}
            onDecrease={() => onPressStep(() => changeReps(stepReps(reps.field.value, -1)))}
            onIncrease={() => onPressStep(() => changeReps(stepReps(reps.field.value, 1)))}
            unit="reps"
            value={reps.field.value}
          />
        </View>
      </View>
      {weightError && <ErrorMessage message={weightError.message} />}
      {repsError && <ErrorMessage message={repsError.message} />}
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.small,
  },
  fields: {
    flexDirection: 'row',
    gap: spacing.small,
  },
  // The weight can have more digits.
  weight: {
    flex: 1.15,
  },
  reps: {
    flex: 1,
  },
});
