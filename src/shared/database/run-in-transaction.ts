import type { SQLiteDatabase } from 'expo-sqlite';

import { createTaskQueue } from './create-task-queue';

const runInTurn = createTaskQueue();

/** All transactions share one connection, so each one waits for the previous one to end. */
export function runInTransaction<Result>(database: SQLiteDatabase, task: () => Promise<Result>) {
  return runInTurn(database, () => runTask(database, task));
}

async function runTask<Result>(database: SQLiteDatabase, task: () => Promise<Result>) {
  let result: Result | undefined;
  await database.withTransactionAsync(async () => {
    result = await task();
  });
  return result as Result;
}
