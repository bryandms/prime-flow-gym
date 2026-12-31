import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  DeletedWorkoutMessage,
  ElapsedTime,
  WorkoutLoadError,
  useWorkout,
  type Workout,
} from '@/entities/workout';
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
  const availableWorkout = workout?.deletedAt ? undefined : workout;
  const exercise = availableWorkout?.exercises.find(
    (candidate) => candidate.id === workoutExerciseId,
  );

  // Until the set is saved, the workout still shows it as pending.
  function finishUnlessSaving(loadedWorkout: Workout) {
    if (!isSavingSet) workoutFinish.finishOrAsk(loadedWorkout);
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader
        title="Ejercicios"
        action={
          availableWorkout && (
            <View style={styles.actions}>
              <ElapsedTime workout={availableWorkout} />
              <Button
                label="Finalizar"
                isLoading={workoutFinish.isFinishing}
                variant="compactSecondary"
                onPress={() => finishUnlessSaving(availableWorkout)}
              />
            </View>
          )
        }
        onBack={() => router.back()}
      />
      <FinishError workoutFinish={workoutFinish} />
      {hasLoadError && <WorkoutLoadError onRetry={loadWorkout} />}
      {workout?.deletedAt && <DeletedWorkoutMessage />}
      {availableWorkout && exercise && (
        <SetLog
          // Starts again if another device finished it, because its sets cannot change any more.
          key={availableWorkout.finishedAt}
          workout={availableWorkout}
          exercise={exercise}
          isSaving={isSavingSet}
          onSavingChange={setIsSavingSet}
          onSaved={loadWorkout}
        />
      )}
      {availableWorkout && <FinishPanel workout={availableWorkout} workoutFinish={workoutFinish} />}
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
