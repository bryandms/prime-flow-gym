import { useController, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import { tidyDuration, writeDuration, type SetsFormState } from '@/entities/exercise';
import type { ExerciseType } from '@/shared/exercise-type';
import { ErrorMessage, spacing } from '@/shared/ui';

import { stepDuration, stepReps, stepWeight } from '../model/step-values';
import { NumberField } from './number-field';

const WEIGHT_STEP = 2.5;

/** In seconds. */
const TIME_STEP = 5;
const CARDIO_STEP = 60;

/** From 10:00, a time does not fit next to the weight on a narrow phone. */
const LONG_TIME_LENGTH = 5;

type SetFieldsProps = {
  form: SetsFormState;
  type: ExerciseType;
  index: number;
  /** Runs the change of a field, or ignores it when the sets cannot change. */
  onEdit: (edit: () => void) => void;
  onWeightWritten: (weight: string) => void;
  /** Runs a press of − or +, or ignores it when it is the second tap on what was in its place. */
  onPressStep: (step: () => void) => void;
};

export function SetFields({
  form: { control, setValue },
  type,
  index,
  onEdit,
  onWeightWritten,
  onPressStep,
}: SetFieldsProps) {
  const reps = useController({ control, name: `sets.${index}.reps` });
  const duration = useController({ control, name: `sets.${index}.duration` });
  const weight = useController({ control, name: `sets.${index}.weight` });
  const weightUnit = useWatch({ control, name: `sets.${index}.weightUnit` });

  const durationStep = type === 'cardio' ? CARDIO_STEP : TIME_STEP;

  const repsError = reps.fieldState.error;
  const durationError = duration.fieldState.error;
  const weightError = weight.fieldState.error;

  function changeReps(text: string) {
    onEdit(() => setValue(`sets.${index}.reps`, text, { shouldValidate: repsError !== undefined }));
  }

  function changeDuration(text: string) {
    onEdit(() =>
      setValue(`sets.${index}.duration`, text, { shouldValidate: durationError !== undefined }),
    );
  }

  function changeWeight(text: string) {
    onEdit(() => {
      setValue(`sets.${index}.weight`, text, { shouldValidate: weightError !== undefined });
      onWeightWritten(text);
    });
  }

  return (
    <View style={styles.content}>
      <View style={styles.fields}>
        {type !== 'cardio' && (
          <View style={styles.wideField}>
            <NumberField
              accessibilityLabel={`Peso en ${weightUnit}, toca para escribir`}
              keyboardType="decimal-pad"
              hasError={weightError !== undefined}
              name={weightUnit}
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
        )}
        {type === 'reps' ? (
          <View style={styles.field}>
            <NumberField
              accessibilityLabel="Repeticiones, toca para escribir"
              keyboardType="number-pad"
              hasError={repsError !== undefined}
              name="reps"
              onChangeText={changeReps}
              onDecrease={() => onPressStep(() => changeReps(stepReps(reps.field.value, -1)))}
              onIncrease={() => onPressStep(() => changeReps(stepReps(reps.field.value, 1)))}
              unit="reps"
              value={reps.field.value}
            />
          </View>
        ) : (
          <View style={styles.wideField}>
            <NumberField
              accessibilityLabel="Tiempo, toca para escribir"
              keyboardType="number-pad"
              hasError={durationError !== undefined}
              hasSmallText={type === 'time' && duration.field.value.length >= LONG_TIME_LENGTH}
              name="tiempo"
              onBlur={() => changeDuration(tidyDuration(duration.field.value))}
              onChangeText={(text) => changeDuration(writeDuration(text))}
              onDecrease={() =>
                onPressStep(() => changeDuration(stepDuration(duration.field.value, -durationStep)))
              }
              onIncrease={() =>
                onPressStep(() => changeDuration(stepDuration(duration.field.value, durationStep)))
              }
              unit="min:s"
              value={duration.field.value}
            />
          </View>
        )}
      </View>
      {weightError && <ErrorMessage message={weightError.message} />}
      {repsError && <ErrorMessage message={repsError.message} />}
      {durationError && <ErrorMessage message={durationError.message} />}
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
  field: {
    flex: 1,
  },
  // Weights and times can have more characters than reps.
  wideField: {
    flex: 1.15,
  },
});
