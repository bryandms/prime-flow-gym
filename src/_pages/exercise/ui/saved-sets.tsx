import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { StyleSheet } from 'react-native';

import { SetsForm, useSetsForm } from '@/entities/exercise';
import { Button, ErrorMessage, ScreenHeader, spacing } from '@/shared/ui';

import type { SavedExercise } from '../api/find-exercise';
import { saveSets } from '../api/save-sets';
import { toSetsInput } from '../model/to-sets-input';
import { useExerciseRemoval } from '../model/use-exercise-removal';

export function SavedSets({ exercise }: { exercise: SavedExercise }) {
  const { id, name, routineId, routineName } = exercise;
  const router = useRouter();
  const database = useSQLiteContext();
  const form = useSetsForm(toSetsInput(exercise));
  const { isSubmitting, isSubmitSuccessful } = form.formState;
  const { isRemoving, hasRemovalFailed, removeAndReturn } = useExerciseRemoval(exercise);

  function removeUnlessSaving() {
    if (!isSubmitting && !isSubmitSuccessful) removeAndReturn();
  }

  return (
    <>
      <ScreenHeader
        title={routineName}
        action={
          <Button
            label="Quitar ejercicio"
            isLoading={isRemoving}
            variant="plain"
            onPress={removeUnlessSaving}
          />
        }
        onBack={() => router.back()}
      />
      {hasRemovalFailed && (
        <ErrorMessage
          message="No se pudo quitar el ejercicio. Inténtalo de nuevo."
          style={styles.removalError}
        />
      )}
      <SetsForm
        exerciseName={name}
        form={form}
        isLocked={isRemoving}
        onSave={(values) => saveSets(database, { routineExerciseId: id, ...values })}
        onSaved={() => router.dismissTo({ pathname: '/routines/[id]', params: { id: routineId } })}
      />
    </>
  );
}

const styles = StyleSheet.create({
  removalError: {
    marginBottom: spacing.medium,
    textAlign: 'center',
  },
});
