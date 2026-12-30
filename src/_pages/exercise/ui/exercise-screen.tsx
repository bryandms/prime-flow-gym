import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SetsForm, useSetsForm } from '@/entities/exercise';
import { LoadError, ScreenHeader, colors, spacing } from '@/shared/ui';

import type { SavedExercise } from '../api/find-exercise';
import { saveSets } from '../api/save-sets';
import { toSetsInput } from '../model/to-sets-input';
import { useSavedExercise } from '../model/use-saved-exercise';

export function ExerciseScreen() {
  const router = useRouter();
  const { routineExerciseId } = useLocalSearchParams<{ routineExerciseId: string }>();
  const { exercise, hasLoadError, loadExercise } = useSavedExercise(routineExerciseId);

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title={exercise?.routineName ?? ''} onBack={() => router.back()} />
      {hasLoadError && (
        <LoadError message="No se pudo cargar el ejercicio." onRetry={loadExercise} />
      )}
      {exercise && <SavedSets exercise={exercise} routineExerciseId={routineExerciseId} />}
    </SafeAreaView>
  );
}

type SavedSetsProps = { exercise: SavedExercise; routineExerciseId: string };

function SavedSets({ exercise, routineExerciseId }: SavedSetsProps) {
  const router = useRouter();
  const database = useSQLiteContext();
  const form = useSetsForm(toSetsInput(exercise));

  return (
    <SetsForm
      exerciseName={exercise.name}
      form={form}
      onSave={(values) => saveSets(database, { routineExerciseId, ...values })}
      onSaved={() =>
        router.dismissTo({ pathname: '/routines/[id]', params: { id: exercise.routineId } })
      }
    />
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
