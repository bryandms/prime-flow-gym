import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button, LoadError, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import type { SavedRoutine } from '../api/find-routine';
import type { RoutineExercise } from '../api/list-exercises';
import { useExercises } from '../model/use-exercises';

export function RoutineExercises({ routine }: { routine: SavedRoutine }) {
  const router = useRouter();
  const { exercises, hasLoadError, loadExercises } = useExercises(routine.id);

  if (hasLoadError) {
    return <LoadError message="No se pudieron cargar los ejercicios." onRetry={loadExercises} />;
  }

  return (
    <View style={styles.content}>
      <View>
        {exercises.map((exercise) => (
          <ExerciseRow key={exercise.id} exercise={exercise} />
        ))}
      </View>
      <Button
        label="Agregar ejercicio"
        icon="plus"
        variant="secondary"
        onPress={() =>
          router.push({
            pathname: '/routines/[id]/exercises/new',
            params: { id: routine.id, routineName: routine.name },
          })
        }
      />
    </View>
  );
}

function ExerciseRow({ exercise: { name, setCount } }: { exercise: RoutineExercise }) {
  return (
    <View style={styles.row}>
      <Text style={styles.name}>{name}</Text>
      <Text style={styles.setCount}>{setCount === 1 ? '1 serie' : `${setCount} series`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.medium,
  },
  row: {
    justifyContent: 'center',
    minHeight: 64,
    paddingVertical: spacing.small,
    borderTopWidth: 1,
    borderTopColor: colors.raisedSurface,
  },
  name: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
  setCount: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
});
