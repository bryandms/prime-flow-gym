import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EMPTY_SET, SetsForm, useSetsForm } from '@/entities/exercise';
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

  return <ReusedSets name={exercise.name} type={exercise.type} place={place} />;
}

type ReusedSetsProps = { name: string; type: ExerciseType; place: RoutinePlace };

function ReusedSets({ name, type, place }: ReusedSetsProps) {
  const router = useRouter();
  const database = useSQLiteContext();
  const setsForm = useSetsForm(type, { sets: [EMPTY_SET], restSeconds: null });

  return (
    <SetsForm
      exerciseName={name}
      type={type}
      form={setsForm}
      onSave={(values) => reuseExercise(database, { ...place, ...values })}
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
