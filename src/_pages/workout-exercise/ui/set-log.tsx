import { useRouter } from 'expo-router';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';

import { WeightUnitSelector } from '@/entities/exercise';
import {
  PlatesBar,
  countDoneExercises,
  describeIncident,
  findExerciseStatus,
  findExerciseOfSet,
  type SavedWorkout,
  type WorkoutExercise,
} from '@/entities/workout';
import { RestBar, RestError, RestPanel, useRestTimer } from '@/features/rest-timer';
import { StopwatchBar, StopwatchButtons, StopwatchError, useStopwatch } from '@/features/stopwatch';
import {
  Button,
  ErrorMessage,
  colors,
  fonts,
  fontSizes,
  spacing,
  usePressPause,
} from '@/shared/ui';

import { findPendingUnit } from '../model/find-pending-unit';
import { useIsKeyboardOpen } from '../model/use-is-keyboard-open';
import { useLastResults } from '../model/use-last-results';
import { useSetLog, type SetLogOptions } from '../model/use-set-log';
import { ExerciseActions } from './exercise-actions';
import { LastResultLabel } from './last-result-label';
import { SetFields } from './set-fields';
import { SetRow } from './set-row';
import { SetStopwatch } from './set-stopwatch';

type SetLogProps = SetLogOptions & { workout: SavedWorkout; exercise: WorkoutExercise };

export function SetLog({ workout, exercise, ...options }: SetLogProps) {
  const router = useRouter();
  const isKeyboardOpen = useIsKeyboardOpen();
  const { name, type, sets, incident } = exercise;
  const isSkipped = incident !== null;
  const isInProgress = workout.finishedAt === null;
  const doneCount = countDoneExercises(workout.exercises);
  const restTimer = useRestTimer({ workoutId: workout.id, onChanged: options.onSaved });
  const stopwatchControls = useStopwatch({
    workoutId: workout.id,
    workout,
    onChanged: loadChangedStopwatch,
  });
  const {
    form,
    currentIndex,
    isSetChosen,
    failedAction,
    editUnlessSaving,
    pressButton,
    pausePresses,
    chooseSet,
    chooseUnit,
    onWeightWritten,
    saveCurrentSet,
    startCurrentSet,
    markCurrentSetAsNotDone,
    addExtraSet,
    removeCurrentSet,
    resume,
  } = useSetLog(exercise, {
    ...options,
    onCompleted: restTimer.start,
    onStarted: stopwatchControls.start,
  });
  // Apart from the pause after a save, when the fields can be edited at once.
  const pauseAfterSkip = usePressPause();
  const { rest, stopwatch } = workout;
  const restingExercise = workout.exercises.find(({ id }) => id === rest?.exerciseId);
  const isRestingHere = restingExercise?.id === exercise.id;
  const showsRestPanel = isRestingHere && !isSetChosen && !isSkipped;
  const currentSet = currentIndex === -1 || isSkipped ? undefined : sets[currentIndex];
  const isCompleted = currentSet !== undefined && currentSet.completedAt !== null;
  const canSkip = isInProgress && !isSkipped && findExerciseStatus(exercise) !== 'done';
  const canUseStopwatch = type !== 'reps' && !isCompleted;
  const canChooseUnit = isInProgress && type !== 'cardio' && !isCompleted;
  const lastResults = useLastResults(exercise);
  const lastResult = lastResults.find(({ setId }) => setId === currentSet?.id);

  /** The buttons change with the stopwatch, and at its end even without a press. */
  async function loadChangedStopwatch() {
    await options.onSaved();
    pausePresses();
    pauseAfterSkip.pausePresses();
  }

  /** Until it is saved, the list would still show the previous stopwatch. */
  async function changeStopwatch(change: () => Promise<boolean>) {
    options.onSavingChange(true);
    await change();
    options.onSavingChange(false);
  }

  function skipRest() {
    pausePresses();
    pauseAfterSkip.pausePresses();
    restTimer.skip();
  }

  const timedExercise = stopwatch && findExerciseOfSet(workout.exercises, stopwatch.setId);

  function openTimedExercise(workoutExerciseId: string) {
    router.replace({
      pathname: '/workouts/[id]/exercises/[workoutExerciseId]',
      params: { id: workout.id, workoutExerciseId },
    });
  }

  const restBar = (
    <>
      <RestError restTimer={restTimer} />
      {rest && !showsRestPanel && (
        <RestBar
          rest={rest}
          exerciseName={isRestingHere ? undefined : restingExercise?.name}
          onSkip={() => pressButton(skipRest)}
        />
      )}
    </>
  );

  if (stopwatch && timedExercise?.id === exercise.id) {
    return (
      <View style={styles.keyboardArea}>
        <SetStopwatch
          workout={workout}
          exercise={exercise}
          stopwatch={stopwatch}
          lastResults={lastResults}
        />
        {restBar}
        <StopwatchError controls={stopwatchControls} />
        <StopwatchButtons
          stopwatch={stopwatch}
          onPause={() => pressButton(() => changeStopwatch(stopwatchControls.pause))}
          onResume={() => pressButton(() => changeStopwatch(stopwatchControls.resume))}
          onFinish={() => pressButton(() => changeStopwatch(stopwatchControls.finish))}
        />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.keyboardArea}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
      >
        {!isKeyboardOpen && <PlatesBar workout={workout} />}
        <View>
          <Text style={styles.doneCount}>
            {`${doneCount} de ${workout.exercises.length} ejercicios completados`}
          </Text>
          <Text accessibilityRole="header" style={styles.title}>
            {name}
          </Text>
        </View>
        <ExerciseActions
          exercise={exercise}
          canSkip={canSkip}
          pressButton={pressButton}
          onSkipped={() => router.back()}
        />
        {incident && (
          <View>
            <Text style={styles.reason}>{describeIncident(incident)}</Text>
            {incident.notes !== null && <Text style={styles.notes}>{incident.notes}</Text>}
          </View>
        )}
        <View>
          {sets.map((set, index) => (
            <SetRow
              key={set.id}
              position={index + 1}
              set={set}
              isCurrent={!showsRestPanel && set === currentSet}
              canCorrect={isInProgress}
              isSkipped={isSkipped}
              onPress={() => pressButton(() => chooseSet(index))}
            />
          ))}
          {isInProgress && !isSkipped && type !== 'cardio' && (
            <>
              {failedAction === 'add' && (
                <ErrorMessage
                  message="No se pudo agregar la serie. Inténtalo de nuevo."
                  style={styles.error}
                />
              )}
              <View style={styles.addButton}>
                <Button
                  label="Agregar serie"
                  icon="plus"
                  variant="link"
                  onPress={() => pressButton(addExtraSet)}
                />
              </View>
            </>
          )}
        </View>
      </ScrollView>
      {stopwatchControls.failure === 'save' && <StopwatchError controls={stopwatchControls} />}
      {stopwatch && timedExercise && (
        <StopwatchBar
          stopwatch={stopwatch}
          exerciseName={timedExercise.name}
          onOpen={() => pressButton(() => openTimedExercise(timedExercise.id))}
        />
      )}
      {restBar}
      {rest && showsRestPanel ? (
        <RestPanel
          rest={rest}
          onSkip={() => pressButton(skipRest)}
          onAddTime={(seconds) => pressButton(() => restTimer.addTime(seconds))}
          onRestart={() => pressButton(restTimer.restart)}
        />
      ) : isSkipped && isInProgress ? (
        <>
          {failedAction === 'resume' && (
            <ErrorMessage
              message="No se pudo retomar el ejercicio. Inténtalo de nuevo."
              style={styles.error}
            />
          )}
          <Button
            label="Retomar ejercicio"
            isLoading={options.isSaving}
            onPress={() => pressButton(resume)}
          />
        </>
      ) : !currentSet ? (
        <Button label="Elegir otro ejercicio" onPress={() => pressButton(() => router.back())} />
      ) : (
        <>
          {lastResult && <LastResultLabel result={lastResult} />}
          {canChooseUnit && (
            <WeightUnitSelector
              value={findPendingUnit(exercise)}
              onChange={(unit) =>
                pauseAfterSkip.pressUnlessPaused(() => editUnlessSaving(() => chooseUnit(unit)))
              }
            />
          )}
          <SetFields
            key={currentSet.id}
            form={form}
            type={type}
            index={currentIndex}
            onEdit={editUnlessSaving}
            onWeightWritten={onWeightWritten}
            onPressStep={pauseAfterSkip.pressUnlessPaused}
          />
          {failedAction === 'save' && (
            <ErrorMessage
              message="No se pudo guardar la serie. Inténtalo de nuevo."
              style={styles.error}
            />
          )}
          {failedAction === 'remove' && (
            <ErrorMessage
              message="No se pudo quitar la serie. Inténtalo de nuevo."
              style={styles.error}
            />
          )}
          {stopwatchControls.failure !== 'save' && <StopwatchError controls={stopwatchControls} />}
          {canUseStopwatch && (
            <Button
              label={`Iniciar serie ${currentIndex + 1}`}
              isLoading={options.isSaving}
              onPress={() => pressButton(startCurrentSet)}
            />
          )}
          {canUseStopwatch ? (
            <Button
              label="Registrar sin cronómetro"
              variant="plain"
              onPress={() => pressButton(saveCurrentSet)}
            />
          ) : (
            <Button
              label={isCompleted ? 'Guardar corrección' : `Completar serie ${currentIndex + 1}`}
              isLoading={options.isSaving}
              onPress={() => pressButton(saveCurrentSet)}
            />
          )}
          {isCompleted && (
            <Button
              label="Marcar como no hecha"
              variant="plain"
              onPress={() => pressButton(markCurrentSetAsNotDone)}
            />
          )}
          {isInProgress && !isCompleted && currentSet.isExtra && (
            <Button
              label="Quitar serie"
              variant="plain"
              onPress={() => pressButton(removeCurrentSet)}
            />
          )}
        </>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  keyboardArea: {
    flex: 1,
    gap: spacing.medium,
  },
  scroll: {
    flex: 1,
  },
  content: {
    gap: spacing.medium,
  },
  addButton: {
    alignItems: 'flex-start',
    paddingHorizontal: spacing.small,
  },
  doneCount: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
  error: {
    textAlign: 'center',
  },
  reason: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
  notes: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
});
