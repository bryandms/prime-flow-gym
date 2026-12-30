import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DeletedRoutineMessage, RoutineForm } from '@/entities/routine';
import { LoadError, ScreenHeader, colors, spacing } from '@/shared/ui';

import { saveChanges } from '../api/save-changes';
import { useExercises } from '../model/use-exercises';
import { useRemovedExercise } from '../model/use-removed-exercise';
import { useSavedRoutine } from '../model/use-saved-routine';
import { DeleteRoutine } from './delete-routine';
import { RoutineExercises } from './routine-exercises';
import { UndoRemoval } from './undo-removal';

export function EditRoutineScreen() {
  const router = useRouter();
  const database = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { routine, hasLoadError, loadRoutine } = useSavedRoutine(id);
  const savedExercises = useExercises(id);
  const { removedExercise, forgetRemovedExercise } = useRemovedExercise();

  function showRestoredExercise() {
    forgetRemovedExercise();
    savedExercises.loadExercises();
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Editar rutina" onBack={() => router.back()} />
      {routine === undefined && hasLoadError && (
        <LoadError message="No se pudo cargar la rutina." onRetry={loadRoutine} />
      )}
      {routine === null && <DeletedRoutineMessage />}
      {routine && (
        <RoutineForm
          savedValues={routine}
          footer={
            removedExercise && (
              <UndoRemoval
                key={removedExercise.id}
                exercise={removedExercise}
                onRestored={showRestoredExercise}
                onTimeout={forgetRemovedExercise}
              />
            )
          }
          onSave={(values) => saveChanges(database, { ...values, id })}
        >
          <RoutineExercises routineId={id} {...savedExercises} />
          <DeleteRoutine routine={routine} />
        </RoutineForm>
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
