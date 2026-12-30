import { Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';

import { colors } from '@/shared/ui';

import { ExerciseDraftProvider, useNewDraft } from '../model/exercise-draft';

/** Holds the exercise while its screens are open, so leaving them discards it. */
export function NewExerciseLayout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const draft = useNewDraft(id);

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
});
