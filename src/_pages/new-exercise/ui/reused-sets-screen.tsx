import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EMPTY_SET, SetsForm, useSetsForm } from '@/entities/exercise';
import { DeletedRoutineMessage } from '@/entities/routine';
import type { ExerciseType } from '@/shared/exercise-type';
import { LoadError, ScreenHeader, colors, spacing } from '@/shared/ui';

import { reuseExercise } from '../api/reuse-exercise';
import { useRoutine } from '../model/use-routine';
import { useSavedExercise } from '../model/use-saved-exercise';

export function ReusedSetsScreen() {
  const { id: routineId, exerciseId } = useLocalSearchParams<{ id: string; exerciseId: string }>();
  const router = useRouter();
  const { routineName, isRoutineDeleted } = useRoutine(routineId);
  const { exercise, hasLoadError, loadExercise } = useSavedExercise(exerciseId);

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title={routineName} onBack={() => router.back()} />
      {isRoutineDeleted && <DeletedRoutineMessage />}
      {!isRoutineDeleted && exercise && (
        <ReusedSets routineId={routineId} exerciseId={exerciseId} {...exercise} />
      )}
      {!isRoutineDeleted && !exercise && hasLoadError && (
        <LoadError message="No se pudo cargar el ejercicio." onRetry={loadExercise} />
      )}
    </SafeAreaView>
  );
}

type ReusedSetsProps = {
  routineId: string;
  exerciseId: string;
  name: string;
  type: ExerciseType;
};

function ReusedSets({ routineId, exerciseId, name, type }: ReusedSetsProps) {
  const router = useRouter();
  const database = useSQLiteContext();
  const setsForm = useSetsForm(type, { sets: [EMPTY_SET], restSeconds: null });

  return (
    <SetsForm
      exerciseName={name}
      type={type}
      form={setsForm}
      onSave={(values) => reuseExercise(database, { routineId, exerciseId, ...values })}
      onSaved={() => router.dismissTo({ pathname: '/routines/[id]', params: { id: routineId } })}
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
