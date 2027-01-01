import type { SQLiteDatabase } from 'expo-sqlite';

import { NEXT_UPDATE_DATE } from '@/shared/database';
import { saveWithBackup } from '@/shared/sync';

/** `idsAbove` are the exercises above its new place, from top to bottom. */
export type Move = { routineId: string; id: string; idsAbove: string[] };

type Place = { id: string; position: number; isRemoved: number };

/**
 * Saves only the rows that change, which take the positions that the routine already uses. The removed
 * exercises move too, so undoing a removal returns it between the same ones. That stays on the phone,
 * because the server never changes a deleted row.
 */
export async function moveExercise(database: SQLiteDatabase, { routineId, id, idsAbove }: Move) {
  await saveWithBackup(database, async () => {
    const places = await listPlaces(database, routineId);
    const movedPlaces = findNewPlaces(places, { id, idsAbove });
    for (const place of movedPlaces) await savePosition(database, place);
    return movedPlaces
      .filter(({ isRemoved }) => !isRemoved)
      .map((place) => ({ table: 'routine_exercises', id: place.id }));
  });
}

function listPlaces(database: SQLiteDatabase, routineId: string) {
  return database.getAllAsync<Place>(
    `SELECT id, position, deleted_at IS NOT NULL AS isRemoved
     FROM routine_exercises
     WHERE routine_id = ?
     ORDER BY position, id`,
    [routineId],
  );
}

function findNewPlaces(places: Place[], { id, idsAbove }: Omit<Move, 'routineId'>) {
  const moved = places.find((place) => place.id === id);
  if (!moved) return [];

  const others = places.filter((place) => place.id !== id);
  // The closest one may not be there, if a download removed it while the exercise was dragged.
  const idAbove = idsAbove.findLast((candidate) => others.some((place) => place.id === candidate));
  const index = others.findIndex((place) => place.id === idAbove) + 1;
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
  for (const [index, place] of ordered.entries()) {
    lastPosition = Math.max(usedPositions[index], lastPosition + 1);
    if (place.position !== lastPosition) changedPlaces.push({ ...place, position: lastPosition });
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
