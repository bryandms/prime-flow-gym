import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatDuration, type Workout } from '@/entities/workout';
import { describeDay, isToday, nameWeekday } from '@/shared/date';
import { colors, fonts, fontSizes, spacing } from '@/shared/ui';

type WorkoutDurationProps = { workout: Workout; finishedAt: Date };

export function WorkoutDuration({ workout, finishedAt }: WorkoutDurationProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.banner, { paddingTop: spacing.extraLarge + insets.top }]}>
      <Text accessibilityRole="header" style={styles.title}>
        {`${workout.routineName} terminada`}
      </Text>
      <Text adjustsFontSizeToFit numberOfLines={1} style={styles.duration}>
        {formatDuration(workout, finishedAt)}
      </Text>
      <Text style={styles.date}>{`Duración total, ${describeDate(finishedAt)}`}</Text>
    </View>
  );
}

function describeDate(date: Date) {
  return isToday(date) ? `hoy ${nameWeekday(date)} ${date.getDate()}` : describeDay(date);
}

const styles = StyleSheet.create({
  banner: {
    gap: spacing.small,
    paddingHorizontal: spacing.extraLarge,
    paddingBottom: spacing.huge,
    backgroundColor: colors.accent,
  },
  title: {
    color: colors.textOnAccent,
    fontFamily: fonts.body,
    fontSize: fontSizes.button,
    fontWeight: '700',
  },
  duration: {
    color: colors.textOnAccent,
    fontFamily: fonts.heading,
    fontSize: fontSizes.hero,
    fontWeight: '700',
  },
  date: {
    color: colors.textOnAccent,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
});
