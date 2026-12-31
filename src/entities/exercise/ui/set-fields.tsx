import { useController, useWatch, type Control } from 'react-hook-form';
import { StyleSheet, Switch, Text, TextInput, View, type TextInputProps } from 'react-native';

import type { ExerciseType } from '@/shared/exercise-type';
import { ErrorMessage, IconButton, colors, fonts, fontSizes, radii, spacing } from '@/shared/ui';

import { tidyDuration, writeDuration } from '../model/duration-text';
import { findResultField } from '../model/result-field';
import type { SetsInput } from '../model/sets-schema';
import { SetRow } from './set-table';

type SetFieldsProps<Values> = {
  control: Control<SetsInput, unknown, Values>;
  type: ExerciseType;
  index: number;
  /** When the sets have different units. */
  showsUnit: boolean;
  /** Runs the change of a field, or ignores it when the sets cannot change. */
  onEdit: (edit: () => void) => void;
  /** When planning it. A set that is done always shows its result. */
  canBeToFailure?: boolean;
  /** Without it, the set cannot be removed. */
  onRemove?: () => void;
};

export function SetFields<Values>({
  control,
  type,
  index,
  showsUnit,
  canBeToFailure = false,
  onEdit,
  onRemove,
}: SetFieldsProps<Values>) {
  const position = index + 1;
  const isTimed = findResultField(type) === 'duration';
  const result = useController({ control, name: `sets.${index}.${findResultField(type)}` });
  const weight = useController({ control, name: `sets.${index}.weight` });
  const { field: mark } = useController({ control, name: `sets.${index}.isToFailure` });
  const weightUnit = useWatch({ control, name: `sets.${index}.weightUnit` });
  const isToFailure = canBeToFailure && mark.value;
  const resultError = isToFailure ? undefined : result.fieldState.error;
  const weightError = weight.fieldState.error;

  function tidyResult() {
    if (isTimed) onEdit(() => result.field.onChange(tidyDuration(result.field.value)));
    result.field.onBlur();
  }

  return (
    <View style={styles.set}>
      <SetRow
        position={position}
        result={
          isToFailure ? (
            <Text style={styles.toFailure}>Al fallo</Text>
          ) : (
            <NumberInput
              accessibilityLabel={`${isTimed ? 'Tiempo' : 'Repeticiones'}, serie ${position}`}
              hasError={resultError !== undefined}
              keyboardType="number-pad"
              onBlur={tidyResult}
              onChangeText={(text) =>
                onEdit(() => result.field.onChange(isTimed ? writeDuration(text) : text))
              }
              value={result.field.value}
            />
          )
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
        mark={
          canBeToFailure && (
            <Switch
              accessibilityLabel={`Al fallo, serie ${position}`}
              onValueChange={(isMarked) => onEdit(() => mark.onChange(isMarked))}
              thumbColor={isToFailure ? colors.textOnAccent : colors.text}
              trackColor={{ false: colors.bar, true: colors.accent }}
              value={isToFailure}
            />
          )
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
      {resultError && <ErrorMessage message={resultError.message} />}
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
  toFailure: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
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
