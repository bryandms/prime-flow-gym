import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RoutineForm } from '@/entities/routine';
import { ScreenHeader, colors, spacing } from '@/shared/ui';

import { findRoutine, type SavedRoutine } from '../api/find-routine';
import { saveChanges } from '../api/save-changes';

export function EditRoutineScreen() {
  const router = useRouter();
  const database = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [routine, setRoutine] = useState<SavedRoutine | null>(null);

  useEffect(() => {
    findRoutine(database, id).then(setRoutine);
  }, [database, id]);

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Editar rutina" onBack={() => router.back()} />
      {routine && (
        <RoutineForm
          savedValues={routine}
          onSave={(values) => saveChanges(database, { ...values, id })}
        />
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
