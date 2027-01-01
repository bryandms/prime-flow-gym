import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { EmptyMessage, FooterError, FooterMessage, LoadError } from '@/shared/ui';

import type { Routine } from '../api/list-routines';
import type { LoadedRoutines } from '../model/use-routines';
import { RoutineCard } from './routine-card';

const RECOVERY_PROGRESS = 'Recuperando tus rutinas…';
const RECOVERY_ERROR = 'No se pudieron recuperar tus rutinas.';

type RoutineListProps = {
  loadedRoutines: LoadedRoutines;
  emptyState: ReactNode;
  header?: ReactNode;
  renderAction?: (routine: Routine) => ReactNode;
  footer?: ReactNode;
};

export function RoutineList({
  loadedRoutines,
  emptyState,
  header,
  renderAction,
  footer,
}: RoutineListProps) {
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
    return (
      <>
        <LoadError message="No se pudieron cargar tus rutinas." onRetry={retryLoading} />
        {footer}
      </>
    );
  }
  if (!routines) {
    return (
      <>
        <View style={styles.emptySpace} />
        {footer}
      </>
    );
  }

  if (routines.length === 0) {
    return (
      <>
        {header}
        {isRecovering && <EmptyMessage message={RECOVERY_PROGRESS} />}
        {hasRecoveryError && <LoadError message={RECOVERY_ERROR} onRetry={retryLoading} />}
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
      ListHeaderComponent={<>{header}</>}
      ListFooterComponent={
        <>
          {isRecovering && <FooterMessage message={RECOVERY_PROGRESS} />}
          {hasRecoveryError && <FooterError message={RECOVERY_ERROR} onRetry={retryLoading} />}
          {hasNextPageError && (
            <FooterError message="No se pudieron cargar más rutinas." onRetry={loadNextRoutines} />
          )}
          {footer}
        </>
      }
      renderItem={({ item }) => <RoutineCard routine={item}>{renderAction?.(item)}</RoutineCard>}
    />
  );
}

const styles = StyleSheet.create({
  emptySpace: {
    flex: 1,
  },
});
