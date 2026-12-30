import { Lucide } from '@react-native-vector-icons/lucide';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, LoadError, colors, fonts, fontSizes, opacities, spacing } from '@/shared/ui';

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
          <ExerciseRow
            key={exercise.id}
            exercise={exercise}
            onPress={() =>
              router.push({
                pathname: '/routines/[id]/exercises/[routineExerciseId]',
                params: { id: routine.id, routineExerciseId: exercise.id },
              })
            }
          />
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

type ExerciseRowProps = { exercise: RoutineExercise; onPress: () => void };

function ExerciseRow({ exercise: { name, setCount }, onPress }: ExerciseRowProps) {
  const setCountLabel = setCount === 1 ? '1 serie' : `${setCount} series`;

  return (
    <Pressable
      accessibilityLabel={`${name}, ${setCountLabel}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.description}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.setCount}>{setCountLabel}</Text>
      </View>
      <Lucide color={colors.mutedText} name="chevron-right" size={20} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.medium,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    minHeight: 64,
    paddingVertical: spacing.small,
    borderTopWidth: 1,
    borderTopColor: colors.raisedSurface,
  },
  description: {
    flex: 1,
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
  pressed: {
    opacity: opacities.pressed,
  },
});
