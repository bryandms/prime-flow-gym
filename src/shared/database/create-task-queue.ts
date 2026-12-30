import type { SQLiteDatabase } from 'expo-sqlite';

/** Returns a function that runs one task at a time for each database, in the order they arrive. */
export function createTaskQueue() {
  const lastTasks = new WeakMap<SQLiteDatabase, Promise<unknown>>();

  return <Result>(database: SQLiteDatabase, task: () => Promise<Result>) => {
    const previousTask = lastTasks.get(database) ?? Promise.resolve();
    const result = previousTask.then(task);
    lastTasks.set(
      database,
      result.catch(() => {}),
    );
    return result;
  };
}
