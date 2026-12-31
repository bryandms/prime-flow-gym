import { useRouter } from 'expo-router';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  PlatesBar,
  countDoneExercises,
  type SavedWorkout,
  type WorkoutExercise,
} from '@/entities/workout';
import { Button, ErrorMessage, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { useIsKeyboardOpen } from '../model/use-is-keyboard-open';
import { useLastResults } from '../model/use-last-results';
import { useRestTimer } from '../model/use-rest-timer';
import { useSetLog, type SetLogOptions } from '../model/use-set-log';
import { LastResultLabel } from './last-result-label';
import { RestPanel } from './rest-panel';
import { SetFields } from './set-fields';
import { SetRow } from './set-row';

type SetLogProps = SetLogOptions & { workout: SavedWorkout; exercise: WorkoutExercise };

export function SetLog({ workout, exercise, ...options }: SetLogProps) {
  const router = useRouter();
  const isKeyboardOpen = useIsKeyboardOpen();
  const { name, sets } = exercise;
  const { rest } = workout;
  const isInProgress = workout.finishedAt === null;
  const doneCount = countDoneExercises(workout.exercises);
  const {
    form,
    currentIndex,
    failedAction,
    editUnlessSaving,
    pressButton,
    pauseButtons,
    chooseSet,
    saveCurrentSet,
    markCurrentSetAsNotDone,
    addExtraSet,
    removeCurrentSet,
  } = useSetLog(exercise, options);
  const currentSet = currentIndex === -1 ? undefined : sets[currentIndex];
  const isCompleted = currentSet !== undefined && currentSet.completedAt !== null;
  const restTimer = useRestTimer({ workoutId: workout.id, onChanged: options.onSaved });
  const lastResults = useLastResults(exercise);
  const lastResult = lastResults.find(({ setId }) => setId === currentSet?.id);

  function skipRest() {
    pauseButtons();
    restTimer.skip();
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
        <View>
          {sets.map((set, index) => (
            <SetRow
              key={set.id}
              position={index + 1}
              set={set}
              isCurrent={!rest && index === currentIndex}
              canCorrect={isInProgress}
              onPress={() => editUnlessSaving(() => chooseSet(index))}
            />
          ))}
          {isInProgress && (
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
      {rest ? (
        <RestPanel rest={rest} onSkip={() => pressButton(skipRest)} />
      ) : !currentSet ? (
        <Button label="Elegir otro ejercicio" onPress={() => pressButton(() => router.back())} />
      ) : (
        <>
          {lastResult && <LastResultLabel result={lastResult} />}
          <SetFields
            key={currentSet.id}
            form={form}
            index={currentIndex}
            onEdit={editUnlessSaving}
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
          <Button
            label={isCompleted ? 'Guardar corrección' : `Completar serie ${currentIndex + 1}`}
            isLoading={options.isSaving}
            onPress={() => pressButton(saveCurrentSet)}
          />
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
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
});
