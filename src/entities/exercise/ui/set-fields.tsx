import { useController, type Control } from 'react-hook-form';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { ErrorMessage, IconButton, colors, fonts, fontSizes, radii, spacing } from '@/shared/ui';

import type { SetsInput, SetsValues } from '../model/sets-schema';
import type { WeightUnit } from '../model/weight-unit';
import { SetRow } from './set-table';

type SetFieldsProps = {
  control: Control<SetsInput, unknown, SetsValues>;
  index: number;
  weightUnit: WeightUnit;
  /** Runs the change of a field, or ignores it when the sets cannot change. */
  onEdit: (edit: () => void) => void;
  onRemove: () => void;
};

export function SetFields({ control, index, weightUnit, onEdit, onRemove }: SetFieldsProps) {
  const position = index + 1;
  const reps = useController({ control, name: `sets.${index}.reps` });
  const weight = useController({ control, name: `sets.${index}.weight` });
  const repsError = reps.fieldState.error;
  const weightError = weight.fieldState.error;

  return (
    <View style={styles.set}>
      <SetRow
        position={position}
        reps={
          <NumberInput
            accessibilityLabel={`Repeticiones, serie ${position}`}
            hasError={repsError !== undefined}
            keyboardType="number-pad"
            onBlur={reps.field.onBlur}
            onChangeText={(text) => onEdit(() => reps.field.onChange(text))}
            value={reps.field.value}
          />
        }
        weight={
          <NumberInput
            accessibilityLabel={`Peso en ${weightUnit}, serie ${position}`}
            hasError={weightError !== undefined}
            keyboardType="decimal-pad"
            onBlur={weight.field.onBlur}
            onChangeText={(text) => onEdit(() => weight.field.onChange(text))}
            value={weight.field.value}
          />
        }
        action={
          <IconButton
            icon="x"
            label={`Quitar serie ${position}`}
            variant="muted"
            onPress={onRemove}
          />
        }
      />
      {repsError && <ErrorMessage message={repsError.message} />}
      {weightError && <ErrorMessage message={weightError.message} />}
    </View>
  );
}

function NumberInput({ hasError, ...inputProps }: TextInputProps & { hasError: boolean }) {
  return <TextInput {...inputProps} style={[styles.input, hasError && styles.inputWithError]} />;
}

const styles = StyleSheet.create({
  set: {
    gap: spacing.extraSmall,
  },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.small,
    backgroundColor: colors.surface,
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.input,
    fontWeight: '700',
    textAlign: 'center',
  },
  inputWithError: {
    borderColor: colors.error,
  },
});
