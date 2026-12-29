import { Pressable, StyleSheet, Text } from 'react-native';

import { colors, fonts, fontSizes } from './theme';

type ButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: keyof typeof variants;
};

export function Button({ label, onPress, disabled, variant = 'primary' }: ButtonProps) {
  const { backgroundColor, color } = variants[variant];

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={() => {
        onPress();
      }}
      style={[styles.button, { backgroundColor }]}
    >
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const variants = {
  primary: { backgroundColor: colors.accent, color: colors.textOnAccent },
};

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 64,
    borderRadius: 14,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: fontSizes.button,
    fontWeight: '700',
  },
});
