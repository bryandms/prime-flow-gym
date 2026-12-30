import { Stack } from 'expo-router';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { backUpRoutines } from '@/entities/routine';
import { useIsSignedIn } from '@/shared/auth';
import { useIsOffline } from '@/shared/network';
import { LoadError, colors, spacing } from '@/shared/ui';

import { migrateDatabase } from '../database/migrate-database';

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
      {isSignedIn && <RoutineBackup />}
      <Stack screenOptions={{ headerShown: false, contentStyle: styles.screen }}>
        <Stack.Protected guard={isSignedIn} redirectTo="sign-in">
          <Stack.Screen name="index" />
          <Stack.Screen name="routines/new" />
          <Stack.Screen name="routines/unavailable" />
          <Stack.Screen name="routines/[id]" />
          <Stack.Screen name="routines/[id]/exercises/new" />
          <Stack.Screen name="routines/[id]/exercises/new-sets" />
          <Stack.Screen name="routines/[id]/exercises/[routineExerciseId]" />
        </Stack.Protected>
        <Stack.Protected guard={!isSignedIn}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
      </Stack>
    </SQLiteProvider>
  );
}

function RoutineBackup() {
  const database = useSQLiteContext();
  const isOffline = useIsOffline();

  useEffect(() => {
    if (!isOffline) backUpRoutines(database);
  }, [database, isOffline]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') backUpRoutines(database);
    });
    return () => subscription.remove();
  }, [database]);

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
