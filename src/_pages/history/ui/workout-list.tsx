import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useEffect, useRef } from 'react';
import { StyleSheet, Text } from 'react-native';

import {
  EmptyMessage,
  FooterError,
  FooterMessage,
  LoadError,
  colors,
  fonts,
  fontSizes,
  spacing,
} from '@/shared/ui';

import { listRows, type HistoryRow } from '../model/list-rows';
import { useHistory } from '../model/use-history';
import { WorkoutRow } from './workout-row';

const RECOVERY_PROGRESS = 'Recuperando tus entrenamientos…';
const RECOVERY_ERROR = 'No se pudieron recuperar tus entrenamientos.';

export function WorkoutList() {
  const {
    workouts,
    isRecovering,
    hasRecoveryError,
    hasLoadError,
    hasNextPageError,
    retryLoading,
    loadNextWorkouts,
  } = useHistory();
  const listRef = useRef<FlashListRef<HistoryRow>>(null);
  const newestWorkoutId = workouts?.[0]?.id;

  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [newestWorkoutId]);

  if (hasLoadError) {
    return <LoadError message="No se pudo cargar tu historial." onRetry={retryLoading} />;
  }
  if (!workouts) return null;

  if (workouts.length === 0) {
    if (isRecovering) return <EmptyMessage message={RECOVERY_PROGRESS} />;
    if (hasRecoveryError) return <LoadError message={RECOVERY_ERROR} onRetry={retryLoading} />;
    return <EmptyMessage message="Aún no tienes entrenamientos." />;
  }

  return (
    <FlashList
      ref={listRef}
      testID="workout-list"
      data={listRows(workouts)}
      getItemType={(row) => row.type}
      keyExtractor={(row) => (row.type === 'month' ? row.month : row.workout.id)}
      maintainVisibleContentPosition={{ disabled: true }}
      onEndReached={loadNextWorkouts}
      ListFooterComponent={
        <>
          {isRecovering && <FooterMessage message={RECOVERY_PROGRESS} />}
          {hasRecoveryError && <FooterError message={RECOVERY_ERROR} onRetry={retryLoading} />}
          {hasNextPageError && (
            <FooterError
              message="No se pudieron cargar más entrenamientos."
              onRetry={loadNextWorkouts}
            />
          )}
        </>
      }
      renderItem={({ item }) =>
        item.type === 'month' ? (
          <Text accessibilityRole="header" style={styles.month}>
            {item.month}
          </Text>
        ) : (
          <WorkoutRow workout={item.workout} />
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  month: {
    paddingTop: spacing.medium,
    paddingBottom: spacing.small,
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
});
