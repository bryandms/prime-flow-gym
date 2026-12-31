/** For example, "12 reps". */
export function countReps(reps: number | null) {
  return reps === 1 ? '1 rep' : `${reps} reps`;
}
