import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';

import { migrateDatabase } from '../database/migrateDatabase';

export function RootLayout() {
  return (
    <SQLiteProvider databaseName="prime-flow-gym.db" onInit={migrateDatabase}>
      <Stack screenOptions={{ headerShown: false }} />
    </SQLiteProvider>
  );
}
