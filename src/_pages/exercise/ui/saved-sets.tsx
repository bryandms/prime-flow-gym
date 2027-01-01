import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { StyleSheet, View } from 'react-native';

import { SetsForm } from '@/entities/exercise';
import { Button, ErrorMessage, ScreenHeader, spacing } from '@/shared/ui';

import type { SavedExercise } from '../api/find-exercise';
import { saveSets } from '../api/save-sets';
import { useExerciseRemoval } from '../model/use-exercise-removal';
import { useSavedSetsForm } from '../model/use-saved-sets-form';

export function SavedSets({ exercise }: { exercise: SavedExercise }) {
  const { name, type, id, routineId, routineName } = exercise;
  const router = useRouter();
  const database = useSQLiteContext();
  const { form, loadedExercise, version } = useSavedSetsForm(exercise);
  const { isSubmitting, isSubmitSuccessful } = form.formState;
  const { isRemoving, hasRemovalFailed, removeAndReturn } = useExerciseRemoval(exercise);

  function removeUnlessSaving() {
    if (!isSubmitting && !isSubmitSuccessful) removeAndReturn();
  }

  function openTechniqueUnlessSaving() {
    if (isSubmitting || isSubmitSuccessful || isRemoving) return;
    router.push({
      pathname: '/routines/[id]/exercises/[routineExerciseId]/technique',
      params: { id: routineId, routineExerciseId: id },
    });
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
        type={type}
        form={form}
        isLocked={isRemoving}
        version={version}
        onSave={(edited) => saveSets(database, { loaded: loadedExercise.current, edited })}
        onSaved={() => router.dismissTo({ pathname: '/routines/[id]', params: { id: routineId } })}
      >
        <View style={styles.technique}>
          <Button
            label="Técnica y video"
            variant="compactSecondary"
            onPress={openTechniqueUnlessSaving}
          />
        </View>
      </SetsForm>
    </>
  );
}

const styles = StyleSheet.create({
  technique: {
    flexDirection: 'row',
  },
  removalError: {
    marginBottom: spacing.medium,
    textAlign: 'center',
  },
});
