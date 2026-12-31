import { readFromDatabase } from './node-sqlite';
import type { serverWorkoutSets } from './supabase-server';

type ServerSet = (typeof serverWorkoutSets)[number];
type PhoneSet = Omit<ServerSet, 'is_to_failure'> & { is_to_failure: number };

/** The sets of the workouts on the phone, as the server would have them. */
export function readWorkoutSets(): (ServerSet & { is_extra: number })[] {
  const sets = readFromDatabase('SELECT * FROM workout_sets') as (PhoneSet & {
    is_extra: number;
  })[];
  return sets.map((set) => ({ ...set, is_to_failure: set.is_to_failure === 1 }));
}
