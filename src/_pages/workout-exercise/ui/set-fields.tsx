import { useController, useWatch } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';

import type { SetsFormState } from '@/entities/exercise';
import { spacing } from '@/shared/ui';

import { NumberField } from './number-field';

type SetFieldsProps = { control: SetsFormState['control']; index: number };

export function SetFields({ control, index }: SetFieldsProps) {
  const reps = useController({ control, name: `sets.${index}.reps` });
  const weight = useController({ control, name: `sets.${index}.weight` });
  const weightUnit = useWatch({ control, name: `sets.${index}.weightUnit` });

  return (
    <View style={styles.fields}>
      <NumberField
        accessibilityLabel={`Peso en ${weightUnit}, toca para escribir`}
        keyboardType="decimal-pad"
        onChangeText={weight.field.onChange}
        unit={weightUnit}
        value={weight.field.value}
      />
      <NumberField
        accessibilityLabel="Repeticiones, toca para escribir"
        keyboardType="number-pad"
        onChangeText={reps.field.onChange}
        unit="reps"
        value={reps.field.value}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fields: {
    flexDirection: 'row',
    gap: spacing.small,
  },
});
