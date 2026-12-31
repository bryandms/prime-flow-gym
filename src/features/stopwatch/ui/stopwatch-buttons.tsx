import { StyleSheet, View } from 'react-native';

import { countSecondsDone, type Stopwatch } from '@/entities/workout';
import { formatTime, useClockValue } from '@/shared/date';
import { Button, spacing } from '@/shared/ui';

type StopwatchButtonsProps = { stopwatch: Stopwatch; onFinish: () => void };

export function StopwatchButtons({ stopwatch, onFinish }: StopwatchButtonsProps) {
  const secondsDone = useClockValue(() => countSecondsDone(stopwatch));

  return (
    <View style={styles.buttons}>
      <Button label={`Terminar y guardar ${formatTime(secondsDone)}`} onPress={onFinish} />
    </View>
  );
}

const styles = StyleSheet.create({
  buttons: {
    gap: spacing.medium,
  },
});
