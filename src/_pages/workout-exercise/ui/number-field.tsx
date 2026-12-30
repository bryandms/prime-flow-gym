import { useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { colors, fonts, fontSizes, radii, spacing } from '@/shared/ui';

type NumberFieldProps = Omit<TextInputProps, 'onBlur' | 'onFocus' | 'style'> & { unit: string };

export function NumberField({ unit, ...inputProps }: NumberFieldProps) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={styles.panel}>
      <Text aria-hidden style={styles.unit}>
        {unit}
      </Text>
      <TextInput
        {...inputProps}
        onBlur={() => setIsFocused(false)}
        onFocus={() => setIsFocused(true)}
        selectTextOnFocus
        style={[styles.input, isFocused && styles.focusedInput]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    flex: 1,
    alignItems: 'stretch',
    gap: spacing.tiny,
    padding: spacing.small,
    borderRadius: radii.medium,
    backgroundColor: colors.surface,
  },
  unit: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    textAlign: 'center',
  },
  input: {
    minHeight: 56,
    paddingVertical: 0,
    paddingHorizontal: 0,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.small,
    backgroundColor: colors.background,
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.panelTitle,
    fontWeight: '700',
    textAlign: 'center',
  },
  focusedInput: {
    borderWidth: 2,
    borderColor: colors.accent,
  },
});
