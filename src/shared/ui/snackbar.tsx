import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, fontSizes, opacities, radii, spacing } from './theme';

type SnackbarProps = { message: string; actionLabel: string; onAction: () => void };

/** Goes right above the main button of the screen, outside the content that scrolls. */
export function Snackbar({ message, actionLabel, onAction }: SnackbarProps) {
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
