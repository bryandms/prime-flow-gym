import { Redirect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SetsForm } from '@/entities/exercise';
import { ScreenHeader, colors, spacing } from '@/shared/ui';

import { saveExercise } from '../api/save-exercise';
import { useExerciseDraft } from '../model/exercise-draft';

export function NewSetsScreen() {
  const router = useRouter();
  const database = useSQLiteContext();
  const { routineId, routineName, details, type, setsForm } = useExerciseDraft();

  // Only a link opens this screen without them.
  if (!details) {
    return (
      <Redirect href={{ pathname: '/routines/[id]/exercises/new', params: { id: routineId } }} />
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title={routineName} onBack={() => router.back()} />
      <SetsForm
        exerciseName={details.name}
        type={type}
        form={setsForm}
        onSave={(values) => saveExercise(database, { routineId, ...details, type, ...values })}
        onSaved={() => router.dismissTo({ pathname: '/routines/[id]', params: { id: routineId } })}
      />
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
