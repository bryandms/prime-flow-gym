import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Rest } from '@/entities/workout';
import { formatTime } from '@/shared/date';
import { colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { useSecondsLeft } from '../model/use-seconds-left';

/** Covers the bottom of the screen, up to its edges. */
export function RestPanel({ rest }: { rest: Rest }) {
  const insets = useSafeAreaInsets();
  const secondsLeft = useSecondsLeft(rest.endsAt);
  const bottomSpace = spacing.extraLarge + insets.bottom;

  return (
    <View style={[styles.panel, { marginBottom: -bottomSpace, paddingBottom: bottomSpace }]}>
      <Text style={styles.label}>Descanso</Text>
      <Text style={styles.clock}>{formatTime(secondsLeft)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    marginHorizontal: -spacing.extraLarge,
    paddingHorizontal: spacing.extraLarge,
    paddingTop: spacing.large,
    backgroundColor: colors.accent,
  },
  label: {
    color: colors.textOnAccent,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
  clock: {
    color: colors.textOnAccent,
    fontFamily: fonts.heading,
    fontSize: fontSizes.clock,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
});
