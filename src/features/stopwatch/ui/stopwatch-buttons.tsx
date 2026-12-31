import { StyleSheet, View } from 'react-native';

import { countSecondsDone, countSecondsLeft, type Stopwatch } from '@/entities/workout';
import { formatTime, useClockValue } from '@/shared/date';
import { Button, spacing } from '@/shared/ui';

type StopwatchButtonsProps = {
  stopwatch: Stopwatch;
  onPause: () => void;
  onResume: () => void;
  onFinish: () => void;
};

export function StopwatchButtons({
  stopwatch,
  onPause,
  onResume,
  onFinish,
}: StopwatchButtonsProps) {
  const isPaused = stopwatch.endsAt === null;
  const secondsDone = useClockValue(() => countSecondsDone(stopwatch));
  const hasEnded = useClockValue(() => countSecondsLeft(stopwatch) === 0);

  return (
    <View style={styles.buttons}>
      {!hasEnded && (
        <Button
          label={isPaused ? 'Reanudar' : 'Pausar'}
          variant="secondary"
          onPress={isPaused ? onResume : onPause}
        />
      )}
      <Button label={`Terminar y guardar ${formatTime(secondsDone)}`} onPress={onFinish} />
    </View>
  );
}

const styles = StyleSheet.create({
  buttons: {
    gap: spacing.medium,
  },
});
