import type { SQLiteDatabase } from 'expo-sqlite';

import { hasStoredSession } from '@/shared/auth';

import { backUpChanges } from './back-up-changes';
import { downloadChanges, findRunningDownload } from './download-changes';

/** Downloads the changes made on other devices, and then uploads the ones made on this one. */
export async function syncChanges(database: SQLiteDatabase) {
  // The one already running may be failing for lack of the connection that just returned.
  await findRunningDownload(database)?.catch(() => {});
  // A failed download is not shown, and does not prevent the upload. The next sync tries again.
  await downloadChanges(database).catch(() => {});
  // The download may have found out that the session is no longer valid.
  if (hasStoredSession()) await backUpChanges(database);
}
