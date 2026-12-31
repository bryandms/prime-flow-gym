import { StyleSheet, Text, View } from 'react-native';

import type { Rest } from '@/entities/workout';
import { formatTime } from '@/shared/date';
import { Button, colors, fonts, fontSizes, radii, spacing } from '@/shared/ui';

import { useSecondsLeft } from '../model/use-seconds-left';

type RestBarProps = {
  rest: Rest;
  /** The exercise that rests, when it is not the open one. */
  exerciseName?: string;
  onSkip: () => void;
};

/** The rest while the user does something else. */
export function RestBar({ rest, exerciseName, onSkip }: RestBarProps) {
  const secondsLeft = useSecondsLeft(rest.endsAt);

  return (
    <View style={styles.bar}>
      <View style={styles.description}>
        <Text style={styles.label}>Descanso</Text>
        {exerciseName !== undefined && <Text style={styles.exerciseName}>{exerciseName}</Text>}
      </View>
      <Text style={styles.clock}>{formatTime(secondsLeft)}</Text>
      <Button label="Saltar descanso" variant="onAccent" onPress={onSkip} />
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
  description: {
    flex: 1,
  },
  label: {
    color: colors.textOnAccent,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
  exerciseName: {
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
