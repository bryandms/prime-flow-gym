import type { SQLiteDatabase } from 'expo-sqlite';

import { NEXT_UPDATE_DATE } from '@/shared/database';
import { saveWithBackup } from '@/shared/sync';

import type { SavedTechnique } from './find-technique';

export async function saveTechnique(
  database: SQLiteDatabase,
  { exerciseId, instructions, videoUrl, notes }: Omit<SavedTechnique, 'exerciseName'>,
) {
  await saveWithBackup(database, async () => {
    await database.runAsync(
      `UPDATE exercises
       SET instructions = $instructions, video_url = $videoUrl, notes = $notes,
         updated_at = ${NEXT_UPDATE_DATE}
       WHERE id = $id`,
      {
        $id: exerciseId,
        $instructions: instructions,
        $videoUrl: videoUrl,
        $notes: notes,
        $now: new Date().toISOString(),
      },
    );
    return [{ table: 'exercises', id: exerciseId }];
  });
}
