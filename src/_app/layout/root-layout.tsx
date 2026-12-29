import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';

import { migrateDatabase } from '../database/migrate-database';

export function RootLayout() {
  return (
    <SQLiteProvider databaseName="prime-flow-gym.db" onInit={migrateDatabase}>
      <Stack screenOptions={{ headerShown: false }} />
    </SQLiteProvider>
  );
}
