import { StyleSheet, Text, View } from 'react-native';

import { Button } from './button';
import { colors, fonts, fontSizes, radii, spacing } from './theme';

type TimerBarProps = {
  label: string;
  /** What the time belongs to. */
  description?: string;
  time: string;
  buttonLabel: string;
  onPress: () => void;
};

/** A running time while the user does something else. */
export function TimerBar({ label, description, time, buttonLabel, onPress }: TimerBarProps) {
  return (
    <View style={styles.bar}>
      <View style={styles.texts}>
        <Text accessibilityLiveRegion="polite" style={styles.label}>
          {label}
        </Text>
        {description !== undefined && <Text style={styles.description}>{description}</Text>}
      </View>
      <Text style={styles.clock}>{time}</Text>
      <Button label={buttonLabel} variant="onAccent" onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
    minHeight: 60,
    paddingVertical: spacing.extraSmall,
    paddingRight: spacing.extraSmall,
    paddingLeft: spacing.large,
    borderRadius: radii.medium,
    backgroundColor: colors.accent,
  },
  texts: {
    flex: 1,
  },
  label: {
    color: colors.textOnAccent,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
  description: {
    color: colors.textOnAccent,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
  clock: {
    color: colors.textOnAccent,
    fontFamily: fonts.heading,
    fontSize: fontSizes.panelTitle,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
});
