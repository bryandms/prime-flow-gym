import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DeletedWorkoutMessage, WorkoutLoadError, useWorkout } from '@/entities/workout';
import { ScreenHeader, colors, spacing } from '@/shared/ui';

import { CorrectionForm } from './correction-form';

export function CorrectExerciseScreen() {
  const router = useRouter();
  const { id, workoutExerciseId } = useLocalSearchParams<{
    id: string;
    workoutExerciseId: string;
  }>();
  const { workout, hasLoadError, loadWorkout } = useWorkout(id);
  const exercise = workout?.exercises.find((candidate) => candidate.id === workoutExerciseId);

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title={workout?.routineName ?? ''} onBack={() => router.back()} />
      {hasLoadError && <WorkoutLoadError onRetry={loadWorkout} />}
      {workout?.deletedAt && <DeletedWorkoutMessage />}
      {workout?.finishedAt && !workout.deletedAt && exercise && (
        <CorrectionForm
          exercise={exercise}
          onSaved={() => router.dismissTo({ pathname: '/history/[id]', params: { id } })}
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
