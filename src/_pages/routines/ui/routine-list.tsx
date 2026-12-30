import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, ErrorMessage, LoadError, fontSizes, spacing } from '@/shared/ui';

import type { Routine } from '../api/list-routines';
import type { LoadedRoutines } from '../model/use-routines';
import { EmptyMessage } from './empty-message';
import { RoutineCard } from './routine-card';

type RoutineListProps = {
  loadedRoutines: LoadedRoutines;
  emptyState: ReactNode;
  footer?: ReactNode;
};

export function RoutineList({ loadedRoutines, emptyState, footer }: RoutineListProps) {
  const {
    routines,
    isRecovering,
    hasRecoveryError,
    hasLoadError,
    hasNextPageError,
    retryLoading,
    loadNextRoutines,
  } = loadedRoutines;
  const listRef = useRef<FlashListRef<Routine>>(null);
  const newestRoutineId = routines?.[0]?.id;

  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [newestRoutineId]);

  if (hasLoadError) {
    return <LoadError message="No se pudieron cargar tus rutinas." onRetry={retryLoading} />;
  }
  if (!routines) return null;

  if (routines.length === 0) {
    return (
      <>
        {isRecovering && <EmptyMessage message="Recuperando tus rutinas…" />}
        {hasRecoveryError && (
          <LoadError message="No se pudieron recuperar tus rutinas." onRetry={retryLoading} />
        )}
        {!isRecovering && !hasRecoveryError && emptyState}
        {footer}
      </>
    );
  }

  return (
    <FlashList
      ref={listRef}
      testID="routine-list"
      data={routines}
      keyExtractor={(routine) => routine.id}
      maintainVisibleContentPosition={{ disabled: true }}
      onEndReached={loadNextRoutines}
      ListFooterComponent={
        <>
          {hasNextPageError && <NextPageError onRetry={loadNextRoutines} />}
          {footer}
        </>
      }
      renderItem={({ item }) => <RoutineCard routine={item} />}
    />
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

const styles = StyleSheet.create({
  nextPageError: {
    gap: spacing.medium,
    paddingBottom: spacing.extraLarge,
  },
  loadError: {
    fontSize: fontSizes.body,
    textAlign: 'center',
  },
});
