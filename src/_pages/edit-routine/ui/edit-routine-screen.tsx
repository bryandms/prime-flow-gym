import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RoutineForm } from '@/entities/routine';
import { LoadError, ScreenHeader, colors, spacing } from '@/shared/ui';

import { saveChanges } from '../api/save-changes';
import { useSavedRoutine } from '../model/use-saved-routine';
import { DeleteRoutine } from './delete-routine';
import { RoutineExercises } from './routine-exercises';

export function EditRoutineScreen() {
  const router = useRouter();
  const database = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { routine, hasLoadError, loadRoutine } = useSavedRoutine(id);

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Editar rutina" onBack={() => router.back()} />
      {hasLoadError && <LoadError message="No se pudo cargar la rutina." onRetry={loadRoutine} />}
      {routine && (
        <RoutineForm
          savedValues={routine}
          onSave={(values) => saveChanges(database, { ...values, id })}
        >
          <RoutineExercises routine={routine} />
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
