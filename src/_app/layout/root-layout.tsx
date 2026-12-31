import { Stack } from 'expo-router';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { updateRestAlert } from '@/entities/workout';
import { useIsSignedIn } from '@/shared/auth';
import { useIsOffline } from '@/shared/network';
import { registerSyncedTables, syncChanges, useDownloadCount } from '@/shared/sync';
import { LoadError, colors, spacing } from '@/shared/ui';

import { migrateDatabase } from '../database/migrate-database';
import { SYNCED_TABLES } from '../database/synced-tables';
import { playOnlyTheSound } from '../notifications/play-only-the-sound';

registerSyncedTables(SYNCED_TABLES);
playOnlyTheSound();

export function RootLayout() {
  const isSignedIn = useIsSignedIn();
  const [hasDatabaseError, setHasDatabaseError] = useState(false);

  function showDatabaseError() {
    // The provider reports its error while rendering, when React does not allow state changes.
    queueMicrotask(() => setHasDatabaseError(true));
  }

  if (hasDatabaseError) {
    return (
      <SafeAreaView style={styles.errorScreen}>
        <LoadError
          message="No se pudieron abrir tus datos."
          onRetry={() => setHasDatabaseError(false)}
        />
      </SafeAreaView>
    );
  }

  return (
    <SQLiteProvider
      databaseName="prime-flow-gym.db"
      onError={showDatabaseError}
      onInit={migrateDatabase}
    >
      {isSignedIn && <ChangesSync />}
      <RestAlertUpdate />
      <Stack screenOptions={{ headerShown: false, contentStyle: styles.screen }}>
        <Stack.Protected guard={isSignedIn} redirectTo="sign-in">
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="routines/new" />
          <Stack.Screen name="routines/unavailable" />
          <Stack.Screen name="routines/[id]" />
          <Stack.Screen name="routines/[id]/exercises/index" />
          <Stack.Screen name="routines/[id]/exercises/new" />
          <Stack.Screen name="routines/[id]/exercises/reuse/[exerciseId]" />
          <Stack.Screen name="routines/[id]/exercises/[routineExerciseId]" />
          <Stack.Screen name="history/[id]" />
          <Stack.Screen name="history/[id]/exercises/[workoutExerciseId]" />
          <Stack.Screen name="workouts/[id]" />
          <Stack.Screen name="workouts/[id]/exercises/[workoutExerciseId]" />
          <Stack.Screen name="workouts/[id]/summary" />
        </Stack.Protected>
        <Stack.Protected guard={!isSignedIn}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
      </Stack>
    </SQLiteProvider>
  );
}

function ChangesSync() {
  const database = useSQLiteContext();
  const isOffline = useIsOffline();

  useEffect(() => {
    if (!isOffline) syncChanges(database);
  }, [database, isOffline]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') syncChanges(database);
    });
    return () => subscription.remove();
  }, [database]);

  return null;
}

/** For what no screen does: a download that finishes the workout, or a change cut short by a close. */
function RestAlertUpdate() {
  const database = useSQLiteContext();
  const downloadCount = useDownloadCount();

  useEffect(() => {
    updateRestAlert(database);
  }, [database, downloadCount]);

  return null;
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
  },
  errorScreen: {
    flex: 1,
    paddingHorizontal: spacing.extraLarge,
    backgroundColor: colors.background,
  },
});
