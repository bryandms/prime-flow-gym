import { useController, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import type { SetsFormState } from '@/entities/exercise';
import { spacing } from '@/shared/ui';

import { stepReps, stepWeight } from '../model/step-values';
import { NumberField } from './number-field';

const WEIGHT_STEP = 2.5;

type SetFieldsProps = { control: SetsFormState['control']; index: number };

export function SetFields({ control, index }: SetFieldsProps) {
  const reps = useController({ control, name: `sets.${index}.reps` });
  const weight = useController({ control, name: `sets.${index}.weight` });
  const weightUnit = useWatch({ control, name: `sets.${index}.weightUnit` });

  return (
    <View style={styles.fields}>
      <View style={styles.weight}>
        <NumberField
          accessibilityLabel={`Peso en ${weightUnit}, toca para escribir`}
          keyboardType="decimal-pad"
          onChangeText={weight.field.onChange}
          onDecrease={() => weight.field.onChange(stepWeight(weight.field.value, -WEIGHT_STEP))}
          onIncrease={() => weight.field.onChange(stepWeight(weight.field.value, WEIGHT_STEP))}
          unit={weightUnit}
          value={weight.field.value}
        />
      </View>
      <View style={styles.reps}>
        <NumberField
          accessibilityLabel="Repeticiones, toca para escribir"
          keyboardType="number-pad"
          onChangeText={reps.field.onChange}
          onDecrease={() => reps.field.onChange(stepReps(reps.field.value, -1))}
          onIncrease={() => reps.field.onChange(stepReps(reps.field.value, 1))}
          unit="reps"
          value={reps.field.value}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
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
