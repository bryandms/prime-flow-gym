import { Controller, type Control } from 'react-hook-form';
import { StyleSheet, TextInput, type TextInputProps } from 'react-native';

import { SetRow, type WeightUnit } from '@/entities/exercise';
import { IconButton, colors, fonts, fontSizes, radii } from '@/shared/ui';

import type { SetsInput, SetsValues } from '../model/sets-schema';

type SetFieldsProps = {
  control: Control<SetsInput, unknown, SetsValues>;
  index: number;
  weightUnit: WeightUnit;
  onRemove: () => void;
};

export function SetFields({ control, index, weightUnit, onRemove }: SetFieldsProps) {
  const position = index + 1;

  return (
    <SetRow
      position={position}
      reps={
        <Controller
          control={control}
          name={`sets.${index}.reps`}
          render={({ field }) => (
            <NumberInput
              accessibilityLabel={`Repeticiones, serie ${position}`}
              keyboardType="number-pad"
              onBlur={field.onBlur}
              onChangeText={field.onChange}
              value={field.value}
            />
          )}
        />
      }
      weight={
        <Controller
          control={control}
          name={`sets.${index}.weight`}
          render={({ field }) => (
            <NumberInput
              accessibilityLabel={`Peso en ${weightUnit}, serie ${position}`}
              keyboardType="decimal-pad"
              onBlur={field.onBlur}
              onChangeText={field.onChange}
              value={field.value}
            />
          )}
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
  );
}

function NumberInput(inputProps: TextInputProps) {
  return <TextInput {...inputProps} style={styles.input} />;
}

const styles = StyleSheet.create({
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
});
