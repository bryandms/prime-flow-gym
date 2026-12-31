import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Rest } from '@/entities/workout';
import { formatTime } from '@/shared/date';
import { Button, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { useSecondsLeft } from '../model/use-seconds-left';

const TIME_STEP = 15;

type RestPanelProps = {
  rest: Rest;
  onSkip: () => void;
  onAddTime: (seconds: number) => void;
  onRestart: () => void;
};

/** Covers the bottom of the screen, up to its edges. */
export function RestPanel({ rest, onSkip, onAddTime, onRestart }: RestPanelProps) {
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
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button
            label={`−${TIME_STEP} s`}
            variant="outlinedOnAccent"
            onPress={() => onAddTime(-TIME_STEP)}
          />
        </View>
        <View style={styles.action}>
          <Button
            label={`+${TIME_STEP} s`}
            variant="outlinedOnAccent"
            onPress={() => onAddTime(TIME_STEP)}
          />
        </View>
        <View style={styles.action}>
          <Button label="Reiniciar" variant="outlinedOnAccent" onPress={onRestart} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    gap: spacing.medium,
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
  actions: {
    flexDirection: 'row',
    gap: spacing.small,
  },
  action: {
    flex: 1,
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
