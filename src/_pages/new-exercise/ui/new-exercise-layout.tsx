import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DeletedRoutineMessage } from '@/entities/routine';
import { ScreenHeader, colors, spacing } from '@/shared/ui';

import { ExerciseDraftProvider, useNewDraft } from '../model/exercise-draft';

/** Holds the exercise while its screens are open, so leaving them discards it. */
export function NewExerciseLayout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const draft = useNewDraft(id);

  if (draft.isRoutineDeleted) {
    return (
      <SafeAreaView style={styles.deletedRoutine}>
        <ScreenHeader
          title="Nuevo ejercicio"
          onBack={() => router.dismissTo({ pathname: '/routines/[id]', params: { id } })}
        />
        <DeletedRoutineMessage />
      </SafeAreaView>
    );
  }

  return (
    <ExerciseDraftProvider value={draft}>
      <Stack screenOptions={{ headerShown: false, contentStyle: styles.screen }} />
    </ExerciseDraftProvider>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
  },
  deletedRoutine: {
    flex: 1,
    paddingHorizontal: spacing.extraLarge,
    paddingTop: spacing.small,
    paddingBottom: spacing.extraLarge,
    backgroundColor: colors.background,
  },
});
