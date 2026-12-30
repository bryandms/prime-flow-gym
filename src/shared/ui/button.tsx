import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { colors, fonts, fontSizes, opacities, radii, spacing } from './theme';

type ButtonProps = {
  label: string;
  onPress: () => void;
  isLoading?: boolean;
  variant?: keyof typeof variants;
};

export function Button({ label, onPress, isLoading = false, variant = 'primary' }: ButtonProps) {
  const { backgroundColor, color } = variants[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: isLoading }}
      disabled={isLoading}
      onPress={() => {
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor },
        isLoading && styles.loading,
        pressed && styles.pressed,
      ]}
    >
      {isLoading && <ActivityIndicator color={color} />}
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const variants = {
  primary: { backgroundColor: colors.accent, color: colors.textOnAccent },
};

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    gap: spacing.small,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 64,
    borderRadius: radii.medium,
  },
  loading: {
    opacity: opacities.loading,
  },
  pressed: {
    opacity: opacities.pressed,
  },
  label: {
    fontFamily: fonts.body,
    fontSize: fontSizes.button,
    fontWeight: '700',
  },
});
