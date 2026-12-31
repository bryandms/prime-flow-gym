import { useController, useWatch, type Control } from 'react-hook-form';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { ErrorMessage, IconButton, colors, fonts, fontSizes, radii, spacing } from '@/shared/ui';

import type { SetsInput } from '../model/sets-schema';
import { SetRow } from './set-table';

type SetFieldsProps<Values> = {
  control: Control<SetsInput, unknown, Values>;
  index: number;
  /** When the sets have different units. */
  showsUnit: boolean;
  /** Runs the change of a field, or ignores it when the sets cannot change. */
  onEdit?: (edit: () => void) => void;
  /** Without it, the set cannot be removed. */
  onRemove?: () => void;
};

export function SetFields<Values>({
  control,
  index,
  showsUnit,
  onEdit = (edit) => edit(),
  onRemove,
}: SetFieldsProps<Values>) {
  const position = index + 1;
  const reps = useController({ control, name: `sets.${index}.reps` });
  const weight = useController({ control, name: `sets.${index}.weight` });
  const weightUnit = useWatch({ control, name: `sets.${index}.weightUnit` });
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
          <View>
            <NumberInput
              accessibilityLabel={`Peso en ${weightUnit}, serie ${position}`}
              hasError={weightError !== undefined}
              hasUnit={showsUnit}
              keyboardType="decimal-pad"
              onBlur={weight.field.onBlur}
              onChangeText={(text) => onEdit(() => weight.field.onChange(text))}
              value={weight.field.value}
            />
            {showsUnit && (
              <View pointerEvents="none" style={styles.unit}>
                <Text aria-hidden style={styles.unitLabel}>
                  {weightUnit}
                </Text>
              </View>
            )}
          </View>
        }
        action={
          onRemove && (
            <IconButton
              icon="x"
              label={`Quitar serie ${position}`}
              variant="muted"
              onPress={onRemove}
            />
          )
        }
      />
      {repsError && <ErrorMessage message={repsError.message} />}
      {weightError && <ErrorMessage message={weightError.message} />}
    </View>
  );
}

type NumberInputProps = TextInputProps & { hasError: boolean; hasUnit?: boolean };

function NumberInput({ hasError, hasUnit, ...inputProps }: NumberInputProps) {
  return (
    <TextInput
      {...inputProps}
      style={[styles.input, hasError && styles.inputWithError, hasUnit && styles.inputWithUnit]}
    />
  );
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
  // Leaves room for the unit, so a long weight does not go under it.
  inputWithUnit: {
    paddingRight: spacing.huge + spacing.small,
  },
  unit: {
    position: 'absolute',
    top: 0,
    right: spacing.small,
    bottom: 0,
    justifyContent: 'center',
  },
  unitLabel: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
});
