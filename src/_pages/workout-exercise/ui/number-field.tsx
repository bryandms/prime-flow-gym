import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { colors, fonts, fontSizes, opacities, radii, spacing } from '@/shared/ui';

type NumberFieldProps = Omit<TextInputProps, 'onFocus' | 'style'> & {
  unit: string;
  /** What − and + change. */
  name: string;
  hasError: boolean;
  /** For a value that does not fit in the usual size. */
  hasSmallText?: boolean;
  onDecrease: () => void;
  onIncrease: () => void;
};

export function NumberField({
  unit,
  name,
  hasError,
  hasSmallText = false,
  onDecrease,
  onIncrease,
  onBlur,
  ...inputProps
}: NumberFieldProps) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={styles.panel}>
      <Text aria-hidden style={styles.unit}>
        {unit}
      </Text>
      <View style={styles.controls}>
        <StepButton label={`Menos ${name}`} symbol="−" onPress={onDecrease} />
        <TextInput
          {...inputProps}
          onBlur={(event) => {
            setIsFocused(false);
            onBlur?.(event);
          }}
          onFocus={() => setIsFocused(true)}
          selectTextOnFocus
          style={[
            styles.input,
            hasSmallText && styles.smallInput,
            isFocused && styles.focusedInput,
            hasError && styles.inputWithError,
          ]}
        />
        <StepButton label={`Más ${name}`} symbol="+" onPress={onIncrease} />
      </View>
    </View>
  );
}

type StepButtonProps = { label: string; symbol: string; onPress: () => void };

function StepButton({ label, symbol, onPress }: StepButtonProps) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.stepButton, pressed && styles.pressed]}
    >
      <Text style={styles.stepSymbol}>{symbol}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: {
    gap: spacing.tiny,
    paddingVertical: spacing.small,
    paddingHorizontal: spacing.tiny,
    borderRadius: radii.medium,
    backgroundColor: colors.surface,
  },
  unit: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    textAlign: 'center',
  },
  controls: {
    flexDirection: 'row',
    gap: 2,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    paddingVertical: 0,
    paddingHorizontal: 0,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.small,
    backgroundColor: colors.background,
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.heading,
    fontWeight: '700',
    textAlign: 'center',
  },
  smallInput: {
    fontSize: fontSizes.body,
  },
  inputWithError: {
    borderColor: colors.error,
  },
  stepButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 44,
    minHeight: 56,
    borderRadius: radii.small,
    backgroundColor: colors.raisedSurface,
  },
  stepSymbol: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.input,
    fontWeight: '700',
  },
  pressed: {
    opacity: opacities.pressed,
  },
  focusedInput: {
    borderWidth: 2,
    borderColor: colors.accent,
  },
});
