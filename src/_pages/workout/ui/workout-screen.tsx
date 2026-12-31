import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  DeletedWorkoutMessage,
  ElapsedTime,
  PlatesBar,
  WorkoutLoadError,
  findExerciseOfSet,
  useWorkout,
} from '@/entities/workout';
import { FinishError, FinishPanel, useWorkoutFinish } from '@/features/finish-workout';
import { RestBar, RestError, useRestTimer } from '@/features/rest-timer';
import { StopwatchBar, StopwatchError, useStopwatch } from '@/features/stopwatch';
import {
  Button,
  ScreenHeader,
  colors,
  fonts,
  fontSizes,
  spacing,
  usePressPause,
} from '@/shared/ui';

import { DiscardWorkout } from './discard-workout';
import { ExerciseRow } from './exercise-row';

export function WorkoutScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { workout, hasLoadError, loadWorkout } = useWorkout(id);
  const workoutFinish = useWorkoutFinish();
  const restTimer = useRestTimer({ workoutId: id, onChanged: loadWorkout });
  const stopwatchControls = useStopwatch({
    workoutId: id,
    workout,
    onChanged: loadChangedStopwatch,
  });
  const stopwatch = workout?.stopwatch;
  const timedExercise = stopwatch && findExerciseOfSet(workout.exercises, stopwatch.setId);
  const restingExercise = workout?.exercises.find(
    (exercise) => exercise.id === workout.rest?.exerciseId,
  );
  const isReading = useRef(false);
  const { pausePresses, pressUnlessPaused } = usePressPause();

  // On returning from an exercise, the screen may not have read yet a set that was just added.
  async function finishLatestVersion() {
    if (isReading.current) return;

    isReading.current = true;
    const latestWorkout = await loadWorkout();
    isReading.current = false;
    if (latestWorkout) workoutFinish.finishOrAsk(latestWorkout);
  }

  function openExercise(workoutExerciseId: string) {
    router.push({
      pathname: '/workouts/[id]/exercises/[workoutExerciseId]',
      params: { id, workoutExerciseId },
    });
  }

  // At its end the rest can take its place, so a tap on it would skip the rest.
  async function loadChangedStopwatch() {
    await loadWorkout();
    pausePresses();
  }

  // The list takes the place of the rest, so a second tap would press what is there.
  function skipRest() {
    pausePresses();
    restTimer.skip();
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader
        title={workout?.routineName ?? ''}
        action={workout && !workout.deletedAt && <ElapsedTime workout={workout} />}
        onBack={() => router.back()}
      />
      {hasLoadError && <WorkoutLoadError onRetry={loadWorkout} />}
      {workout?.deletedAt && <DeletedWorkoutMessage />}
      {workout && !workout.deletedAt && (
        <>
          <ScrollView contentContainerStyle={styles.content}>
            <PlatesBar workout={workout} />
            <View>
              <Text accessibilityRole="header" style={styles.title}>
                Elige un ejercicio
              </Text>
              <Text style={styles.hint}>
                Hazlos en cualquier orden. Puedes dejar uno a medias y volver.
              </Text>
            </View>
            <View>
              {workout.exercises.map((exercise) => (
                <ExerciseRow
                  key={exercise.id}
                  exercise={exercise}
                  onPress={() => pressUnlessPaused(() => openExercise(exercise.id))}
                />
              ))}
            </View>
            {workout.finishedAt === null && (
              <DiscardWorkout workoutId={workout.id} pressUnlessPaused={pressUnlessPaused} />
            )}
          </ScrollView>
          {stopwatch && timedExercise && (
            <View style={styles.timer}>
              <StopwatchError controls={stopwatchControls} />
              <StopwatchBar
                stopwatch={stopwatch}
                exerciseName={timedExercise.name}
                onOpen={() => pressUnlessPaused(() => openExercise(timedExercise.id))}
              />
            </View>
          )}
          {workout.rest && (
            <View style={styles.timer}>
              <RestError restTimer={restTimer} />
              <RestBar
                rest={workout.rest}
                exerciseName={restingExercise?.name}
                onSkip={() => pressUnlessPaused(skipRest)}
              />
            </View>
          )}
          <FinishError workoutFinish={workoutFinish} />
          <Button
            label="Finalizar entrenamiento"
            isLoading={workoutFinish.isFinishing}
            variant="secondary"
            onPress={() => pressUnlessPaused(finishLatestVersion)}
          />
          <FinishPanel workout={workout} workoutFinish={workoutFinish} />
        </>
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
  content: {
    gap: spacing.medium,
    paddingBottom: spacing.medium,
  },
  timer: {
    gap: spacing.medium,
    marginBottom: spacing.medium,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
  hint: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
});
