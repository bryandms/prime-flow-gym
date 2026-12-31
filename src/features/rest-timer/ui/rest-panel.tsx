import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Rest } from '@/entities/workout';
import { formatTime } from '@/shared/date';
import { Button, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { useSecondsLeft } from '../model/use-seconds-left';

type RestPanelProps = { rest: Rest; onSkip: () => void };

/** Covers the bottom of the screen, up to its edges. */
export function RestPanel({ rest, onSkip }: RestPanelProps) {
  const insets = useSafeAreaInsets();
  const secondsLeft = useSecondsLeft(rest.endsAt);
  const bottomSpace = spacing.extraLarge + insets.bottom;

  return (
    <View style={[styles.panel, { marginBottom: -bottomSpace, paddingBottom: bottomSpace }]}>
      <View style={styles.row}>
        <View style={styles.time}>
          <Text style={styles.label}>Descanso</Text>
          <Text style={styles.clock}>{formatTime(secondsLeft)}</Text>
        </View>
        <Button label="Saltar descanso" variant="onAccent" onPress={onSkip} />
      </View>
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
  },
  time: {
    flex: 1,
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
