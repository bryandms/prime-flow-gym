import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LoadError, ScreenHeader, colors, spacing } from '@/shared/ui';

import { useSavedExercise } from '../model/use-saved-exercise';
import { SavedSets } from './saved-sets';

export function ExerciseScreen() {
  const router = useRouter();
  const { routineExerciseId } = useLocalSearchParams<{ routineExerciseId: string }>();
  const { exercise, hasLoadError, loadExercise } = useSavedExercise(routineExerciseId);

  return (
    <SafeAreaView style={styles.screen}>
      {exercise ? (
        <SavedSets exercise={exercise} />
      ) : (
        <ScreenHeader title="" onBack={() => router.back()} />
      )}
      {!exercise && hasLoadError && (
        <LoadError message="No se pudo cargar el ejercicio." onRetry={loadExercise} />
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
