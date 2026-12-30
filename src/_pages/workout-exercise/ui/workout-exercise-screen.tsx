import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ElapsedTime, WorkoutLoadError, useWorkout } from '@/entities/workout';
import { FinishError, FinishPanel, useWorkoutFinish } from '@/features/finish-workout';
import { Button, ScreenHeader, colors, spacing } from '@/shared/ui';

import { SetLog } from './set-log';

export function WorkoutExerciseScreen() {
  const router = useRouter();
  const { id, workoutExerciseId } = useLocalSearchParams<{
    id: string;
    workoutExerciseId: string;
  }>();
  const { workout, hasLoadError, loadWorkout } = useWorkout(id);
  const workoutFinish = useWorkoutFinish();
  const exercise = workout?.exercises.find((candidate) => candidate.id === workoutExerciseId);

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader
        title="Ejercicios"
        action={
          workout && (
            <View style={styles.actions}>
              <ElapsedTime workout={workout} />
              <Button
                label="Finalizar"
                isLoading={workoutFinish.isFinishing}
                variant="compactSecondary"
                onPress={() => workoutFinish.finishOrAsk(workout)}
              />
            </View>
          )
        }
        onBack={() => router.back()}
      />
      <FinishError workoutFinish={workoutFinish} />
      {hasLoadError && <WorkoutLoadError onRetry={loadWorkout} />}
      {workout && exercise && (
        <SetLog workout={workout} exercise={exercise} onSaved={loadWorkout} />
      )}
      {workout && <FinishPanel workout={workout} workoutFinish={workoutFinish} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
  },
  screen: {
    flex: 1,
    paddingHorizontal: spacing.extraLarge,
    paddingTop: spacing.small,
    paddingBottom: spacing.extraLarge,
    backgroundColor: colors.background,
  },
});
