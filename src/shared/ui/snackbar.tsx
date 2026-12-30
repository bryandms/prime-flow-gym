import { useEffect, useEffectEvent } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, fontSizes, opacities, radii, spacing } from './theme';

const VISIBLE_TIME = 6_000;

type SnackbarProps = {
  message: string;
  actionLabel: string;
  onAction: () => void;
  onTimeout: () => void;
  /** Without it, the message stays until the screen removes it. */
  isTimed?: boolean;
};

/**
 * Goes right above the main button of the screen, outside the content that scrolls. A new message
 * needs its own `key`, so it gets its full time.
 */
export function Snackbar({
  message,
  actionLabel,
  onAction,
  onTimeout,
  isTimed = true,
}: SnackbarProps) {
  const hide = useEffectEvent(onTimeout);

  useEffect(() => {
    if (!isTimed) return;
    const timer = setTimeout(() => hide(), VISIBLE_TIME);
    return () => clearTimeout(timer);
  }, [isTimed]);

  return (
    <View style={styles.bar}>
      <Text accessibilityLiveRegion="polite" style={styles.message}>
        {message}
      </Text>
      <Pressable
        accessibilityLabel={actionLabel}
        accessibilityRole="button"
        onPress={() => {
          onAction();
        }}
        style={({ pressed }) => [styles.action, pressed && styles.pressed]}
      >
        <Text style={styles.actionLabel}>{actionLabel}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    minHeight: 52,
    marginBottom: spacing.medium,
    paddingLeft: spacing.large,
    paddingRight: spacing.small,
    borderRadius: radii.small,
    backgroundColor: colors.text,
  },
  message: {
    flex: 1,
    color: colors.background,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
  action: {
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: spacing.small,
  },
  actionLabel: {
    color: colors.background,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  pressed: {
    opacity: opacities.pressed,
  },
});
