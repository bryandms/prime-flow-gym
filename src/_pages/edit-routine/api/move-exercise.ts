import type { SQLiteDatabase } from 'expo-sqlite';

import { NEXT_UPDATE_DATE } from '@/shared/database';
import { saveWithBackup } from '@/shared/sync';

/** `idsAbove` are the exercises above its new place, from top to bottom. */
export type Move = { routineId: string; id: string; idsAbove: string[] };

type Place = { id: string; position: number };

/** Saves only the rows that change, which take the positions that the routine already uses. */
export async function moveExercise(database: SQLiteDatabase, { routineId, id, idsAbove }: Move) {
  await saveWithBackup(database, async () => {
    const places = await listPlaces(database, routineId);
    const movedPlaces = findNewPlaces(places, { id, idsAbove });
    for (const place of movedPlaces) await savePosition(database, place);
    return movedPlaces.map((place) => ({ table: 'routine_exercises', id: place.id }));
  });
}

function listPlaces(database: SQLiteDatabase, routineId: string) {
  return database.getAllAsync<Place>(
    `SELECT id, position
     FROM routine_exercises
     WHERE routine_id = ? AND deleted_at IS NULL
     ORDER BY position, id`,
    [routineId],
  );
}

function findNewPlaces(places: Place[], { id, idsAbove }: Omit<Move, 'routineId'>) {
  const moved = places.find((place) => place.id === id);
  if (!moved) return [];

  const others = places.filter((place) => place.id !== id);
  const index = others.findLastIndex((place) => idsAbove.includes(place.id)) + 1;
  const ordered = [...others.slice(0, index), moved, ...others.slice(index)];
  return findChangedPlaces(
    ordered,
    places.map(({ position }) => position),
  );
}

/** Two devices can give the same position to different exercises. Each one gets its own here. */
function findChangedPlaces(ordered: Place[], usedPositions: number[]) {
  const changedPlaces: Place[] = [];
  let lastPosition = -Infinity;
  for (const [index, { id, position }] of ordered.entries()) {
    lastPosition = Math.max(usedPositions[index], lastPosition + 1);
    if (position !== lastPosition) changedPlaces.push({ id, position: lastPosition });
  }
  return changedPlaces;
}

function savePosition(database: SQLiteDatabase, { id, position }: Place) {
  return database.runAsync(
    `UPDATE routine_exercises
     SET position = $position, updated_at = ${NEXT_UPDATE_DATE}
     WHERE id = $id`,
    { $id: id, $position: position, $now: new Date().toISOString() },
  );
}
