import { formatTime } from '@/shared/date';

import type { WorkoutSet } from '../api/find-workout';

/** What was measured in the set, for example "12 reps" or "1:30". */
export function describeResult({ reps, duration }: Pick<WorkoutSet, 'reps' | 'duration'>) {
  if (duration !== null) return formatTime(duration);
  return reps === 1 ? '1 rep' : `${reps} reps`;
}
