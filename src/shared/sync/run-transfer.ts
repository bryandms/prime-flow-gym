import { createTaskQueue } from '@/shared/database';

/**
 * A download and an upload never run at the same time. Otherwise, a download read before an upload
 * and saved after it would undo the edit, which is no longer in the outbox.
 */
export const runTransfer = createTaskQueue();
