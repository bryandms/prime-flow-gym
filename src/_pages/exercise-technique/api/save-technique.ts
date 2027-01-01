import type { SQLiteDatabase } from 'expo-sqlite';

import type { Technique } from '@/entities/exercise';
import { NEXT_UPDATE_DATE } from '@/shared/database';
import { saveWithBackup } from '@/shared/sync';

import type { SavedTechnique } from './find-technique';

type EditedTechnique = { loaded: SavedTechnique; edited: Technique };

/**
 * Writes only what the user changed since the technique was loaded: a download may have saved newer
 * values meanwhile, which the user never saw.
 */
export async function saveTechnique(database: SQLiteDatabase, { loaded, edited }: EditedTechnique) {
  const hasNewInstructions = edited.instructions !== loaded.instructions;
  const hasNewVideo = edited.videoUrl !== loaded.videoUrl;
  const hasNewNotes = edited.notes !== loaded.notes;
  if (!hasNewInstructions && !hasNewVideo && !hasNewNotes) return;

  await saveWithBackup(database, async () => {
    await database.runAsync(
      `UPDATE exercises
       SET instructions = iif($hasNewInstructions, $instructions, instructions),
         video_url = iif($hasNewVideo, $videoUrl, video_url),
         notes = iif($hasNewNotes, $notes, notes),
         updated_at = ${NEXT_UPDATE_DATE}
       WHERE id = $id`,
      {
        $id: loaded.exerciseId,
        $instructions: edited.instructions,
        $videoUrl: edited.videoUrl,
        $notes: edited.notes,
        $hasNewInstructions: hasNewInstructions ? 1 : 0,
        $hasNewVideo: hasNewVideo ? 1 : 0,
        $hasNewNotes: hasNewNotes ? 1 : 0,
        $now: new Date().toISOString(),
      },
    );
    return [{ table: 'exercises', id: loaded.exerciseId }];
  });
}
