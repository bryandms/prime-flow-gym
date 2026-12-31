import { StyleSheet, Text, View } from 'react-native';

import { countSecondsLeft, type Stopwatch } from '@/entities/workout';
import { formatTime, useClockValue } from '@/shared/date';
import { colors, fonts, fontSizes } from '@/shared/ui';

import { DIAL_SIZE, StopwatchRing } from './stopwatch-ring';

/** From an hour on, the time does not fit inside the ring in the usual size. */
const HOUR = 3_600;

export function StopwatchDial({ stopwatch }: { stopwatch: Stopwatch }) {
  const { target, endsAt } = stopwatch;
  const secondsLeft = useClockValue(() => countSecondsLeft(stopwatch));

  return (
    <View style={styles.dial}>
      <StopwatchRing partLeft={secondsLeft / target} />
      <Text maxFontSizeMultiplier={1} style={[styles.time, target >= HOUR && styles.longTime]}>
        {formatTime(secondsLeft)}
      </Text>
      <Text style={styles.target}>{`de ${formatTime(target)}`}</Text>
      {endsAt === null && <Text style={styles.pause}>En pausa</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  dial: {
    alignItems: 'center',
    alignSelf: 'center',
    justifyContent: 'center',
    width: DIAL_SIZE,
    height: DIAL_SIZE,
  },
  time: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.stopwatch,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
  longTime: {
    fontSize: fontSizes.display,
  },
  pause: {
    color: colors.lightAccent,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
  target: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
});
