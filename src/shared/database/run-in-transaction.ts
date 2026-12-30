import type { SQLiteDatabase } from 'expo-sqlite';

const lastTransactions = new WeakMap<SQLiteDatabase, Promise<unknown>>();

/** All transactions share one connection, so each one waits for the previous one to end. */
export function runInTransaction<Result>(database: SQLiteDatabase, task: () => Promise<Result>) {
  const previousTransaction = lastTransactions.get(database) ?? Promise.resolve();
  const transaction = previousTransaction.then(() => runTask(database, task));
  lastTransactions.set(
    database,
    transaction.catch(() => {}),
  );
  return transaction;
}

async function runTask<Result>(database: SQLiteDatabase, task: () => Promise<Result>) {
  let result: Result | undefined;
  await database.withTransactionAsync(async () => {
    result = await task();
  });
  return result as Result;
}
