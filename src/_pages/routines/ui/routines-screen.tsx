import { Lucide } from '@react-native-vector-icons/lucide';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ErrorMessage, LoadError, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import type { Routine } from '../api/list-routines';
import { useRoutines } from '../model/use-routines';

export function RoutinesScreen() {
  const { routines, hasLoadError, hasNextPageError, loadRoutines, loadNextRoutines } =
    useRoutines();
  const listRef = useRef<FlashListRef<Routine>>(null);
  const newestRoutineId = routines?.[0]?.id;

  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [newestRoutineId]);

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          Tus rutinas
        </Text>
        {routines && routines.length > 0 && <AddRoutineButton />}
      </View>
      {hasLoadError && (
        <LoadError message="No se pudieron cargar tus rutinas." onRetry={loadRoutines} />
      )}
      {routines?.length === 0 && <EmptyState />}
      {routines && routines.length > 0 && (
        <FlashList
          ref={listRef}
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
