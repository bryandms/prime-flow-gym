import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DeletedRoutineMessage } from '@/entities/routine';
import { EmptyMessage, LoadError, ScreenHeader, colors, spacing } from '@/shared/ui';

import { useSavedExercise } from '../model/use-saved-exercise';
import { SavedSets } from './saved-sets';

export function ExerciseScreen() {
  const router = useRouter();
  const { routineExerciseId } = useLocalSearchParams<{ routineExerciseId: string }>();
  const { exercise, hasLoadError, loadExercise } = useSavedExercise(routineExerciseId);

  const isDeleted = exercise && (exercise.isRemoved || exercise.isRoutineDeleted);

  return (
    <SafeAreaView style={styles.screen}>
      {exercise && !isDeleted ? (
        <SavedSets exercise={exercise} />
      ) : (
        <ScreenHeader title={exercise?.routineName ?? ''} onBack={() => router.back()} />
      )}
      {isDeleted &&
        (exercise.isRoutineDeleted ? (
          <DeletedRoutineMessage />
        ) : (
          <EmptyMessage message="Este ejercicio se quitó en otro dispositivo." />
        ))}
      {!exercise && hasLoadError && (
        <LoadError message="No se pudo cargar el ejercicio." onRetry={loadExercise} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: spacing.extraLarge,
    paddingTop: spacing.small,
    paddingBottom: spacing.extraLarge,
    backgroundColor: colors.background,
  },
});
