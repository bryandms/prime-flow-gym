import { countSecondsShown, type ShownStopwatch } from '@/entities/workout';
import { formatTime, useClockValue } from '@/shared/date';
import { TimerBar } from '@/shared/ui';

type StopwatchBarProps = {
  stopwatch: ShownStopwatch;
  exerciseName?: string;
  onOpen: () => void;
};

/** The stopwatch while the user does something else. */
export function StopwatchBar({ stopwatch, exerciseName, onOpen }: StopwatchBarProps) {
  const seconds = useClockValue(() => countSecondsShown(stopwatch));

  return (
    <TimerBar
      label={stopwatch.endsAt === null ? 'En pausa' : 'Cronómetro'}
      description={exerciseName}
      time={formatTime(seconds)}
      buttonLabel="Ver"
      onPress={onOpen}
    />
  );
}
