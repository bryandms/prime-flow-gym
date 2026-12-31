import { StyleSheet, Text, View } from 'react-native';

import { countSecondsShown, type ShownStopwatch } from '@/entities/workout';
import { formatTime, useClockValue } from '@/shared/date';
import { colors, fonts, fontSizes } from '@/shared/ui';

import { DIAL_SIZE, StopwatchRing } from './stopwatch-ring';

/** From an hour on, the time does not fit inside the ring in the usual size. */
const HOUR = 3_600;

export function StopwatchDial({ stopwatch }: { stopwatch: ShownStopwatch }) {
  const { target, isToFailure, endsAt } = stopwatch;
  const seconds = useClockValue(() => countSecondsShown(stopwatch));
  const longestTime = isToFailure ? seconds : target;

  return (
    <View style={styles.dial}>
      <StopwatchRing partLeft={isToFailure ? 1 : seconds / target} />
      <Text maxFontSizeMultiplier={1} style={[styles.time, longestTime >= HOUR && styles.longTime]}>
        {formatTime(seconds)}
      </Text>
      <Text style={styles.target}>{isToFailure ? 'al fallo' : `de ${formatTime(target)}`}</Text>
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
