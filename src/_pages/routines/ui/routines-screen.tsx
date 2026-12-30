import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useHasBackupFailed } from '@/entities/routine';
import { useIsOffline } from '@/shared/network';
import {
  Button,
  ErrorMessage,
  IconButton,
  LoadError,
  colors,
  fonts,
  fontSizes,
  radii,
  spacing,
} from '@/shared/ui';

import type { Routine } from '../api/list-routines';
import { useRoutines } from '../model/use-routines';

export function RoutinesScreen() {
  const {
    routines,
    isRecovering,
    hasRecoveryError,
    hasLoadError,
    hasNextPageError,
    retryLoading,
    loadNextRoutines,
  } = useRoutines();
  const listRef = useRef<FlashListRef<Routine>>(null);
  const newestRoutineId = routines?.[0]?.id;
  const isEmpty = routines?.length === 0;
  const showsRecoveryError = isEmpty && hasRecoveryError;
  const showsError = hasLoadError || showsRecoveryError || hasNextPageError;
  const hasNoRoutines = isEmpty && !isRecovering && !hasRecoveryError;

  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [newestRoutineId]);

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" style={styles.title}>
            Tus rutinas
          </Text>
          {routines && !hasNoRoutines && <AddRoutineButton />}
        </View>
        {!showsError && <SyncNotice />}
      </View>
      {hasLoadError && (
        <LoadError message="No se pudieron cargar tus rutinas." onRetry={retryLoading} />
      )}
      {isEmpty && isRecovering && <RecoveringState />}
      {showsRecoveryError && (
        <LoadError message="No se pudieron recuperar tus rutinas." onRetry={retryLoading} />
      )}
      {hasNoRoutines && <EmptyState />}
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
          renderItem={({ item }) => <RoutineCard routine={item} />}
        />
      )}
    </SafeAreaView>
  );
}

function SyncNotice() {
  const isOffline = useIsOffline();
  const hasBackupFailed = useHasBackupFailed();
  if (!isOffline && !hasBackupFailed) return null;

  return (
    <Text style={styles.syncNotice}>
      {isOffline
        ? 'Sin conexión. Tus cambios están guardados en el teléfono.'
        : 'Hay cambios sin sincronizar.'}
    </Text>
  );
}

function AddRoutineButton() {
  const router = useRouter();

  return (
    <IconButton
      icon="plus"
      label="Crear rutina"
      variant="filled"
      onPress={() => router.push('/routines/new')}
    />
  );
}

function RecoveringState() {
  return (
    <View style={styles.centeredContent}>
      <Text style={styles.message}>Recuperando tus rutinas…</Text>
    </View>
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

function RoutineCard({ routine: { id, name } }: { routine: Routine }) {
  const router = useRouter();

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{name}</Text>
      <Button
        label="Editar"
        accessibilityLabel={`Editar ${name}`}
        variant="link"
        onPress={() => router.push({ pathname: '/routines/[id]', params: { id } })}
      />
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
    marginBottom: spacing.medium,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
  },
  title: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
  syncNotice: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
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
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.small,
    marginBottom: spacing.medium,
    padding: spacing.large,
    borderRadius: radii.large,
    backgroundColor: colors.surface,
  },
  cardTitle: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.heading,
    fontWeight: '700',
  },
});
