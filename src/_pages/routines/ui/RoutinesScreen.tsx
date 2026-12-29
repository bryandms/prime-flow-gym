import { Lucide } from '@react-native-vector-icons/lucide';
import { FlashList } from '@shopify/flash-list';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ErrorMessage, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { listRoutines, type Routine } from '../api/listRoutines';

export function RoutinesScreen() {
  const database = useSQLiteContext();
  const [routines, setRoutines] = useState<Routine[]>();
  const [hasLoadError, setHasLoadError] = useState(false);
  const [hasNextPageError, setHasNextPageError] = useState(false);

  const loadRoutines = useCallback(async () => {
    try {
      setRoutines(await listRoutines(database));
      setHasLoadError(false);
      setHasNextPageError(false);
    } catch {
      setRoutines(undefined);
      setHasLoadError(true);
    }
  }, [database]);

  async function loadNextRoutines() {
    const lastRoutine = routines?.at(-1);
    if (!lastRoutine) return;

    try {
      const nextRoutines = await listRoutines(database, lastRoutine);
      setHasNextPageError(false);
      if (nextRoutines.length === 0) return;

      // The list may have changed while loading: only add to the one this page continues.
      setRoutines((current) =>
        current?.at(-1)?.id === lastRoutine.id ? [...current, ...nextRoutines] : current,
      );
    } catch {
      setHasNextPageError(true);
    }
  }

  useFocusEffect(
    useCallback(() => {
      loadRoutines();
    }, [loadRoutines]),
  );

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          Tus rutinas
        </Text>
        {routines && routines.length > 0 && <AddRoutineButton />}
      </View>
      {hasLoadError && <LoadError onRetry={loadRoutines} />}
      {routines?.length === 0 && <EmptyState />}
      {routines && routines.length > 0 && (
        <FlashList
          testID="routine-list"
          data={routines}
          keyExtractor={(routine) => routine.id}
          maintainVisibleContentPosition={{ disabled: true }}
          onEndReached={loadNextRoutines}
          ListFooterComponent={
            hasNextPageError ? <NextPageError onRetry={loadNextRoutines} /> : null
          }
          renderItem={({ item }) => <RoutineCard name={item.name} />}
        />
      )}
    </SafeAreaView>
  );
}

function AddRoutineButton() {
  const router = useRouter();

  return (
    <Pressable
      accessibilityLabel="Crear rutina"
      accessibilityRole="button"
      onPress={() => router.push('/routines/new')}
      style={styles.addButton}
    >
      <Lucide color={colors.text} name="plus" size={20} />
    </Pressable>
  );
}

function EmptyState() {
  const router = useRouter();

  return (
    <View style={styles.centeredContent}>
      <Text style={styles.message}>Aún no tienes rutinas.</Text>
      <Button label="Crear rutina" onPress={() => router.push('/routines/new')} />
    </View>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.centeredContent}>
      <ErrorMessage message="No se pudieron cargar tus rutinas." style={styles.loadError} />
      <Button label="Reintentar" onPress={onRetry} />
    </View>
  );
}

function NextPageError({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.nextPageError}>
      <ErrorMessage message="No se pudieron cargar más rutinas." style={styles.loadError} />
      <Button label="Reintentar" onPress={onRetry} />
    </View>
  );
}

function RoutineCard({ name }: { name: string }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{name}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: spacing.extraLarge,
    paddingTop: spacing.extraLarge,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    marginBottom: spacing.medium,
  },
  title: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
  addButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.raisedSurface,
  },
  centeredContent: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.extraLarge,
  },
  message: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    textAlign: 'center',
  },
  nextPageError: {
    gap: spacing.medium,
    paddingBottom: spacing.extraLarge,
  },
  loadError: {
    fontSize: fontSizes.body,
    textAlign: 'center',
  },
  card: {
    marginBottom: spacing.medium,
    padding: spacing.large,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  cardTitle: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.heading,
    fontWeight: '700',
  },
});
