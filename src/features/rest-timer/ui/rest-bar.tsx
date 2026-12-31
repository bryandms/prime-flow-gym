import type { Rest } from '@/entities/workout';
import { TimerBar } from '@/shared/ui';

import { useRestClock } from '../model/use-rest-clock';

type RestBarProps = {
  rest: Rest;
  /** The exercise that rests, when it is not the open one. */
  exerciseName?: string;
  onSkip: () => void;
};

/** The rest while the user does something else. */
export function RestBar({ rest, exerciseName, onSkip }: RestBarProps) {
  const { label, time, skipLabel } = useRestClock(rest);

  return (
    <TimerBar
      label={label}
      description={exerciseName}
      time={time}
      buttonLabel={skipLabel}
      onPress={onSkip}
    />
  );
}
