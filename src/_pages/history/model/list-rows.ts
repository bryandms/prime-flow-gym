import type { FinishedWorkout } from '@/entities/workout';
import { describeMonth } from '@/shared/date';

export type HistoryRow =
  { type: 'month'; month: string } | { type: 'workout'; workout: FinishedWorkout };

/** The workouts, with a heading before the first one of each month. */
export function listRows(workouts: FinishedWorkout[]) {
  return workouts.flatMap((workout, index): HistoryRow[] => {
    const month = findMonth(workout);
    const isSameMonth = index > 0 && findMonth(workouts[index - 1]) === month;
    const row: HistoryRow = { type: 'workout', workout };
    return isSameMonth ? [row] : [{ type: 'month', month }, row];
  });
}

function findMonth({ finishedAt }: FinishedWorkout) {
  return describeMonth(new Date(finishedAt));
}
