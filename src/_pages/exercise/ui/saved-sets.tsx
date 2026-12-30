import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { SetsForm, useSetsForm } from '@/entities/exercise';
import { Button, ScreenHeader } from '@/shared/ui';

import type { SavedExercise } from '../api/find-exercise';
import { removeExercise } from '../api/remove-exercise';
import { saveSets } from '../api/save-sets';
import { toSetsInput } from '../model/to-sets-input';

export function SavedSets({ exercise }: { exercise: SavedExercise }) {
  const { id, name, routineId, routineName } = exercise;
  const router = useRouter();
  const database = useSQLiteContext();
  const form = useSetsForm(toSetsInput(exercise));

  function returnToRoutine() {
    router.dismissTo({ pathname: '/routines/[id]', params: { id: routineId } });
  }

  async function removeAndReturn() {
    await removeExercise(database, id);
    router.dismissTo({
      pathname: '/routines/[id]',
      params: { id: routineId, removedExerciseId: id },
    });
  }

  return (
    <>
      <ScreenHeader
        title={routineName}
        action={<Button label="Quitar ejercicio" variant="plain" onPress={removeAndReturn} />}
        onBack={() => router.back()}
      />
      <SetsForm
        exerciseName={name}
        form={form}
        onSave={(values) => saveSets(database, { routineExerciseId: id, ...values })}
        onSaved={returnToRoutine}
      />
    </>
  );
}
