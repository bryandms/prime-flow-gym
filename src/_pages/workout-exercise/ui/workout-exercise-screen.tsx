import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ElapsedTime, WorkoutLoadError, useWorkout, type Workout } from '@/entities/workout';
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
  const [isSavingSet, setIsSavingSet] = useState(false);
  const exercise = workout?.exercises.find((candidate) => candidate.id === workoutExerciseId);

  // Until the set is saved, the workout still shows it as pending.
  function finishUnlessSaving(loadedWorkout: Workout) {
    if (!isSavingSet) workoutFinish.finishOrAsk(loadedWorkout);
  }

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
                onPress={() => finishUnlessSaving(workout)}
              />
            </View>
          )
        }
        onBack={() => router.back()}
      />
      <FinishError workoutFinish={workoutFinish} />
      {hasLoadError && <WorkoutLoadError onRetry={loadWorkout} />}
      {workout && exercise && (
        <SetLog
          workout={workout}
          exercise={exercise}
          isSaving={isSavingSet}
          onSavingChange={setIsSavingSet}
          onSaved={loadWorkout}
        />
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
