import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useIsSignedIn } from '@/shared/auth';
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
      <Stack screenOptions={{ headerShown: false, contentStyle: styles.screen }}>
        <Stack.Protected guard={isSignedIn} redirectTo="sign-in">
          <Stack.Screen name="index" />
          <Stack.Screen name="routines/new" />
        </Stack.Protected>
        <Stack.Protected guard={!isSignedIn}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
      </Stack>
    </SQLiteProvider>
  );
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
