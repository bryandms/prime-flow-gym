import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SetRow, SetTableHeader, type WeightUnit } from '@/entities/exercise';
import { LoadError, ScreenHeader, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import type { SavedExercise } from '../api/find-exercise';
import { useSavedExercise } from '../model/use-saved-exercise';

export function ExerciseScreen() {
  const router = useRouter();
  const { routineExerciseId } = useLocalSearchParams<{ routineExerciseId: string }>();
  const { exercise, hasLoadError, loadExercise } = useSavedExercise(routineExerciseId);

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title={exercise?.routineName ?? ''} onBack={() => router.back()} />
      {hasLoadError && (
        <LoadError message="No se pudo cargar el ejercicio." onRetry={loadExercise} />
      )}
      {exercise && <SavedSets exercise={exercise} />}
    </SafeAreaView>
  );
}

function SavedSets({ exercise: { name, weightUnit, sets } }: { exercise: SavedExercise }) {
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>
        {name}
      </Text>
      <SetTableHeader weightLabel="Peso" />
      {sets.map(({ id, position, reps, weight }) => (
        <SetRow
          key={id}
          testID="saved-set"
          position={position}
          reps={<Text style={styles.value}>{reps}</Text>}
          weight={<Text style={styles.value}>{formatWeight(weight, weightUnit)}</Text>}
        />
      ))}
    </ScrollView>
  );
}

function formatWeight(weight: number | null, unit: WeightUnit) {
  return weight === null ? 'Sin peso' : `${String(weight).replace('.', ',')} ${unit}`;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: spacing.extraLarge,
    paddingTop: spacing.small,
    backgroundColor: colors.background,
  },
  content: {
    gap: spacing.medium,
    paddingBottom: spacing.extraLarge,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
  value: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.input,
    fontWeight: '700',
    textAlign: 'center',
  },
});
