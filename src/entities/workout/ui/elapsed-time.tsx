import { useEffect, useState } from 'react';
import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { colors, fonts, fontSizes } from '@/shared/ui';

import type { Workout } from '../api/find-workout';
import { formatDuration } from '../model/workout-duration';

const REFRESH_TIME = 1_000;

type ElapsedTimeProps = { workout: Workout; prefix?: string; style?: StyleProp<TextStyle> };

/** The time since the workout started. The timer only refreshes the text: it does not count. */
export function ElapsedTime({ workout, prefix = '', style }: ElapsedTimeProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), REFRESH_TIME);
    return () => clearInterval(timer);
  }, []);

  return <Text style={[styles.time, style]}>{`${prefix}${formatDuration(workout, now)}`}</Text>;
}

const styles = StyleSheet.create({
  time: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
});
