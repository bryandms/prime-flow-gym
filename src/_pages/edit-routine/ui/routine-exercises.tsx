import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, ErrorMessage, LoadError, spacing } from '@/shared/ui';

import type { useExercises } from '../model/use-exercises';
import { useExerciseOrder } from '../model/use-exercise-order';
import { findShift, useRowDrag } from '../model/use-row-drag';
import { DragHandle } from './drag-handle';
import { ExerciseRow } from './exercise-row';

type RoutineExercisesProps = ReturnType<typeof useExercises> & { routineId: string };

export function RoutineExercises({
  routineId,
  exercises: savedExercises,
  hasLoadError,
  loadExercises,
}: RoutineExercisesProps) {
  const router = useRouter();
  const { exercises, isSaving, hasFailed, holdOrder, releaseOrder, moveTo } = useExerciseOrder({
    routineId,
    savedExercises,
    loadExercises,
  });
  const ids = useMemo(() => exercises.map(({ id }) => id), [exercises]);
  const { drag, offset, measureRow, ...dragActions } = useRowDrag({
    ids,
    onGrab: holdOrder,
    onDrop: moveTo,
    onCancel: releaseOrder,
  });

  if (hasLoadError) {
    return <LoadError message="No se pudieron cargar los ejercicios." onRetry={loadExercises} />;
  }

  return (
    <View style={styles.content}>
      <View>
        {exercises.map((exercise, index) => (
          <ExerciseRow
            key={exercise.id}
            exercise={exercise}
            movement={
              drag && {
                shift: findShift(drag, index),
                dragOffset: drag.index === index ? offset : null,
              }
            }
            handle={
              exercises.length > 1 && (
                <DragHandle
                  exercise={exercise}
                  isFirst={index === 0}
                  isLast={index === exercises.length - 1}
                  isDisabled={isSaving}
                  {...dragActions}
                  onStep={(step) => moveTo(exercise.id, index + step)}
                />
              )
            }
            onPress={() =>
              router.push({
                pathname: '/routines/[id]/exercises/[routineExerciseId]',
                params: { id: routineId, routineExerciseId: exercise.id },
              })
            }
            onMeasure={(layout) => measureRow(exercise.id, layout)}
          />
        ))}
      </View>
      {hasFailed && (
        <ErrorMessage
          message="No se pudo cambiar el orden. Inténtalo de nuevo."
          style={styles.error}
        />
      )}
      <Button
        label="Agregar ejercicio"
        icon="plus"
        variant="secondary"
        onPress={() =>
          router.push({
            pathname: '/routines/[id]/exercises',
            params: { id: routineId },
          })
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.medium,
  },
  error: {
    textAlign: 'center',
  },
});
