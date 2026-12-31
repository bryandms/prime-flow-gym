import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  EMPTY_SET,
  SetsForm,
  plannedSetSchemas,
  useSetsForm,
  type SetsValues,
} from '@/entities/exercise';
import { DeletedRoutineMessage } from '@/entities/routine';
import type { ExerciseType } from '@/shared/exercise-type';
import { EmptyMessage, LoadError, ScreenHeader, colors, spacing } from '@/shared/ui';

import type { RoutinePlace } from '../api/find-saved-exercise';
import { reuseExercise } from '../api/reuse-exercise';
import { useRoutine } from '../model/use-routine';
import { useSavedExercise } from '../model/use-saved-exercise';

export function ReusedSetsScreen() {
  const { id: routineId, exerciseId } = useLocalSearchParams<{ id: string; exerciseId: string }>();
  const router = useRouter();
  const { routineName, isRoutineDeleted } = useRoutine(routineId);
  const savedExercise = useSavedExercise(routineId, exerciseId);

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title={routineName} onBack={() => router.back()} />
      {isRoutineDeleted ? <DeletedRoutineMessage /> : <ChosenExercise {...savedExercise} />}
    </SafeAreaView>
  );
}

type ChosenExerciseProps = ReturnType<typeof useSavedExercise>;

function ChosenExercise({ exercise, place, hasLoadError, loadExercise }: ChosenExerciseProps) {
  if (!exercise) {
    return (
      hasLoadError && <LoadError message="No se pudo cargar el ejercicio." onRetry={loadExercise} />
    );
  }
  if (exercise.isInRoutine) return <EmptyMessage message="Este ejercicio ya está en la rutina." />;

  return (
    <ReusedSets
      name={exercise.name}
      type={exercise.type}
      place={place}
      onSaveError={loadExercise}
    />
  );
}

type ReusedSetsProps = {
  name: string;
  type: ExerciseType;
  place: RoutinePlace;
  /** Loads the exercise again, because it may be in the routine now. */
  onSaveError: () => Promise<void>;
};

function ReusedSets({ name, type, place, onSaveError }: ReusedSetsProps) {
  const router = useRouter();
  const database = useSQLiteContext();
  const setsForm = useSetsForm(plannedSetSchemas[type], { sets: [EMPTY_SET], restSeconds: null });

  async function save(values: SetsValues) {
    try {
      await reuseExercise(database, { ...place, ...values });
    } catch (error) {
      await onSaveError();
      throw error;
    }
  }

  return (
    <SetsForm
      exerciseName={name}
      type={type}
      form={setsForm}
      onSave={save}
      onSaved={() =>
        router.dismissTo({ pathname: '/routines/[id]', params: { id: place.routineId } })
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
