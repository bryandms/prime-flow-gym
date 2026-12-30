import { Lucide } from '@react-native-vector-icons/lucide';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { colors, opacities, radii } from './theme';

type IconButtonProps = {
  icon: ComponentProps<typeof Lucide>['name'];
  label: string;
  onPress: () => void;
  variant?: keyof typeof variants;
};

export function IconButton({ icon, label, onPress, variant = 'plain' }: IconButtonProps) {
  const { backgroundColor, iconColor, iconSize } = variants[variant];

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor }, pressed && styles.pressed]}
    >
      <Lucide color={iconColor} name={icon} size={iconSize} />
    </Pressable>
  );
}

const variants = {
  plain: { backgroundColor: 'transparent', iconColor: colors.text, iconSize: 24 },
  filled: { backgroundColor: colors.raisedSurface, iconColor: colors.text, iconSize: 20 },
  muted: { backgroundColor: 'transparent', iconColor: colors.mutedText, iconSize: 20 },
};

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 48,
    height: 48,
    borderRadius: radii.small,
  },
  pressed: {
    opacity: opacities.pressed,
  },
});
