import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';

import { EmptyMessage, LoadError } from '@/shared/ui';

import type { SavedExercise } from '../api/list-saved-exercises';
import { searchExercises } from '../model/search-exercises';
import { useSavedExercises } from '../model/use-saved-exercises';
import { SavedExerciseRow } from './saved-exercise-row';

type SavedExercisesProps = { routineId: string; searchText: string };

export function SavedExercises({ routineId, searchText }: SavedExercisesProps) {
  const router = useRouter();
  const { exercises, hasLoadError, loadExercises } = useSavedExercises(routineId);
  const listRef = useRef<FlashListRef<SavedExercise>>(null);

  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [searchText]);

  if (hasLoadError) {
    return <LoadError message="No se pudieron cargar los ejercicios." onRetry={loadExercises} />;
  }
  if (!exercises) return null;
  if (exercises.length === 0) {
    return <EmptyMessage message="Todavía no tienes ejercicios guardados." />;
  }

  const matches = searchExercises(exercises, searchText);
  if (matches.length === 0) {
    return <EmptyMessage message="Ningún ejercicio coincide con la búsqueda." />;
  }

  return (
    <FlashList
      ref={listRef}
      data={matches}
      keyExtractor={(exercise) => exercise.id}
      keyboardShouldPersistTaps="handled"
      maintainVisibleContentPosition={{ disabled: true }}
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
