import { findExerciseStatus, type Workout } from '@/entities/workout';

/** What the user leaves without completing, or undefined when nothing is pending. */
export function describePendingExercises({ exercises }: Workout) {
  const unfinished = exercises.filter((exercise) => findExerciseStatus(exercise) === 'inProgress');
  const pendingCount = exercises.filter(
    (exercise) => findExerciseStatus(exercise) === 'pending',
  ).length;
  const parts = [
    ...(unfinished.length > 0 ? [describeUnfinished(unfinished.map(({ name }) => name))] : []),
    ...(pendingCount > 0 ? [describeNotStarted(pendingCount)] : []),
  ];
  if (parts.length === 0) return undefined;

  const [firstLetter, ...otherLetters] = parts.join(' y ');
  return `${firstLetter.toUpperCase()}${otherLetters.join('')}. Se guardará lo que ya hiciste.`;
}

function describeUnfinished(names: string[]) {
  if (names.length === 1) return `${names[0]} quedó a medias`;
  return `${names.length} ejercicios quedaron a medias`;
}

function describeNotStarted(count: number) {
  return count === 1 ? 'hay 1 ejercicio sin empezar' : `hay ${count} ejercicios sin empezar`;
}
