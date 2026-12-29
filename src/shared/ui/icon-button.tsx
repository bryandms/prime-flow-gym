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
  const { backgroundColor, iconSize } = variants[variant];

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor }, pressed && styles.pressed]}
    >
      <Lucide color={colors.text} name={icon} size={iconSize} />
    </Pressable>
  );
}

const variants = {
  plain: { backgroundColor: 'transparent', iconSize: 24 },
  filled: { backgroundColor: colors.raisedSurface, iconSize: 20 },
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
