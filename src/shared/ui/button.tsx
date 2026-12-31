import { Lucide } from '@react-native-vector-icons/lucide';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { colors, fonts, fontSizes, opacities, radii, spacing } from './theme';

type ButtonProps = {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  icon?: ComponentProps<typeof Lucide>['name'];
  isLoading?: boolean;
  variant?: keyof typeof variants;
};

export function Button({
  label,
  onPress,
  accessibilityLabel,
  icon,
  isLoading = false,
  variant = 'primary',
}: ButtonProps) {
  const { button: buttonStyle, label: labelStyle } = variants[variant];

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      accessibilityState={{ busy: isLoading }}
      disabled={isLoading}
      onPress={() => {
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        buttonStyle,
        isLoading && styles.loading,
        pressed && styles.pressed,
      ]}
    >
      {isLoading && <ActivityIndicator color={labelStyle.color} />}
      {icon && <Lucide color={labelStyle.color} name={icon} size={20} />}
      <Text style={[styles.label, labelStyle]}>{label}</Text>
    </Pressable>
  );
}

const variants = {
  primary: {
    button: { minHeight: 64, backgroundColor: colors.accent },
    label: { color: colors.textOnAccent, fontSize: fontSizes.button },
  },
  compactPrimary: {
    button: {
      minHeight: 52,
      paddingHorizontal: spacing.huge,
      backgroundColor: colors.accent,
    },
    label: { color: colors.textOnAccent, fontSize: fontSizes.body },
  },
  secondary: {
    button: { minHeight: 48, backgroundColor: colors.raisedSurface },
    label: { color: colors.text, fontSize: fontSizes.body },
  },
  compactSecondary: {
    button: {
      minHeight: 48,
      paddingHorizontal: spacing.medium,
      backgroundColor: colors.raisedSurface,
    },
    label: { color: colors.text, fontSize: fontSizes.body },
  },
  onAccent: {
    button: {
      minHeight: 48,
      paddingHorizontal: spacing.medium,
      backgroundColor: colors.textOnAccent,
    },
    label: { color: colors.text, fontSize: fontSizes.body },
  },
  outlinedOnAccent: {
    button: { minHeight: 52, borderWidth: 2, borderColor: colors.textOnAccent },
    label: { color: colors.textOnAccent, fontSize: fontSizes.body },
  },
  plain: {
    button: { minHeight: 48 },
    label: { color: colors.text, fontSize: fontSizes.body },
  },
  link: {
    button: { minHeight: 44, paddingHorizontal: spacing.tiny },
    label: { color: colors.lightAccent, fontSize: fontSizes.body },
  },
};

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    gap: spacing.small,
    alignItems: 'center',
    justifyContent: 'center',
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
    fontWeight: '700',
  },
});
