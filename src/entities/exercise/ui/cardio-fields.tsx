import { useController, type Control } from 'react-hook-form';
import { StyleSheet, Text, View } from 'react-native';

import { TextField, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { writeDuration } from '../model/duration-text';
import type { SetsInput, SetsValues } from '../model/sets-schema';

type CardioFieldsProps = {
  control: Control<SetsInput, unknown, SetsValues>;
  /** Runs the change of the field, or ignores it when it cannot change. */
  onEdit: (edit: () => void) => void;
};

export function CardioFields({ control, onEdit }: CardioFieldsProps) {
  const { field, fieldState } = useController({ control, name: 'sets.0.duration' });

  return (
    <View style={styles.fields}>
      <TextField
        label="Duración (min:s)"
        errorMessage={fieldState.error?.message}
        keyboardType="number-pad"
        onBlur={field.onBlur}
        onChangeText={(text) => onEdit(() => field.onChange(writeDuration(text)))}
        value={field.value}
      />
      <Text style={styles.hint}>El cardio se hace en una sola serie.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fields: {
    gap: spacing.extraSmall,
  },
  hint: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
});
