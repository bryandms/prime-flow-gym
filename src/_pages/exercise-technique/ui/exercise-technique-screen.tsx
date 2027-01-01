import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LoadError, ScreenHeader, colors, spacing } from '@/shared/ui';

import { useSavedTechnique } from '../model/use-saved-technique';
import { TechniqueForm } from './technique-form';

export function ExerciseTechniqueScreen() {
  const router = useRouter();
  const { routineExerciseId } = useLocalSearchParams<{ routineExerciseId: string }>();
  const { technique, hasLoadError, loadTechnique } = useSavedTechnique(routineExerciseId);

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Técnica y video" onBack={() => router.back()} />
      {technique && <TechniqueForm technique={technique} />}
      {!technique && hasLoadError && (
        <LoadError message="No se pudo cargar el ejercicio." onRetry={loadTechnique} />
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
