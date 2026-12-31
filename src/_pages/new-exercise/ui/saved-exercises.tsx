import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';

import { EmptyMessage, FooterError, FooterMessage, LoadError } from '@/shared/ui';

import type { SavedExercise } from '../api/list-saved-exercises';
import { searchExercises } from '../model/search-exercises';
import { useSavedExercises } from '../model/use-saved-exercises';
import { SavedExerciseRow } from './saved-exercise-row';

const RECOVERY_PROGRESS = 'Recuperando tus ejercicios…';
const RECOVERY_ERROR = 'No se pudieron recuperar tus ejercicios.';

type SavedExercisesProps = { routineId: string; searchText: string };

export function SavedExercises({ routineId, searchText }: SavedExercisesProps) {
  const router = useRouter();
  const { exercises, isRecovering, hasRecoveryError, hasLoadError, retryLoading } =
    useSavedExercises(routineId);
  const listRef = useRef<FlashListRef<SavedExercise>>(null);

  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [searchText]);

  if (hasLoadError) {
    return <LoadError message="No se pudieron cargar los ejercicios." onRetry={retryLoading} />;
  }
  if (!exercises) return null;
  if (exercises.length === 0) {
    if (isRecovering) return <EmptyMessage message={RECOVERY_PROGRESS} />;
    if (hasRecoveryError) return <LoadError message={RECOVERY_ERROR} onRetry={retryLoading} />;
    return <EmptyMessage message="Todavía no tienes ejercicios guardados." />;
  }

  const matches = searchExercises(exercises, searchText);
  const recoveryNotice = (
    <>
      {isRecovering && <FooterMessage message={RECOVERY_PROGRESS} />}
      {hasRecoveryError && <FooterError message={RECOVERY_ERROR} onRetry={retryLoading} />}
    </>
  );
  if (matches.length === 0) {
    return (
      <>
        <EmptyMessage message="Ningún ejercicio coincide con la búsqueda." />
        {recoveryNotice}
      </>
    );
  }

  return (
    <FlashList
      ref={listRef}
      data={matches}
      keyExtractor={(exercise) => exercise.id}
      keyboardShouldPersistTaps="handled"
      maintainVisibleContentPosition={{ disabled: true }}
      ListFooterComponent={recoveryNotice}
      renderItem={({ item: exercise }) => (
        <SavedExerciseRow
          exercise={exercise}
          onPress={() =>
            router.push({
              pathname: '/routines/[id]/exercises/reuse/[exerciseId]',
              params: { id: routineId, exerciseId: exercise.id },
            })
          }
        />
      )}
    />
  );
}
