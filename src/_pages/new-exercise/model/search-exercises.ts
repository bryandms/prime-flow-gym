import type { SavedExercise } from '../api/list-saved-exercises';

export function searchExercises(exercises: SavedExercise[], searchText: string) {
  const text = simplify(searchText.trim());
  return exercises.filter(({ name }) => simplify(name).includes(text));
}

/** Without accents or capital letters. */
function simplify(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}
