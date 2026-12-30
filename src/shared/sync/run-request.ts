import type { SQLiteDatabase } from 'expo-sqlite';

import { discardSupabaseClient } from '@/shared/auth';

type LimitedRequest<Result> = { send: () => Promise<Result>; timeLimit: number };

/** Only one runs at a time for each database, because transfers wait for each other. */
const cancellations = new WeakMap<SQLiteDatabase, () => void>();

/** Stops waiting after the time limit, or when the request is cancelled. */
export async function runRequest<Result>(
  database: SQLiteDatabase,
  { send, timeLimit }: LimitedRequest<Result>,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const interruption = new Promise<never>((_resolve, reject) => {
    // Covers the session renewal too, which the library retries for about 30 seconds.
    timer = setTimeout(() => {
      // A retry would share the renewal that is still waiting.
      discardSupabaseClient();
      reject(new Error('The request took too long.'));
    }, timeLimit);
    cancellations.set(database, () => reject(new Error('The request was cancelled.')));
  });
  try {
    return await Promise.race([send(), interruption]);
  } finally {
    clearTimeout(timer);
    cancellations.delete(database);
  }
}

/** Its reply is ignored. The changes of a cancelled upload stay in the outbox. */
export function cancelRequest(database: SQLiteDatabase) {
  cancellations.get(database)?.();
}
