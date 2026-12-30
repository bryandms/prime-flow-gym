import { useRouter } from 'expo-router';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  PlatesBar,
  countDoneExercises,
  type Workout,
  type WorkoutExercise,
} from '@/entities/workout';
import { Button, ErrorMessage, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { useIsKeyboardOpen } from '../model/use-is-keyboard-open';
import { useSetLog } from '../model/use-set-log';
import { SetFields } from './set-fields';
import { SetRow } from './set-row';

type SetLogProps = { workout: Workout; exercise: WorkoutExercise; onSaved: () => Promise<void> };

export function SetLog({ workout, exercise, onSaved }: SetLogProps) {
  const router = useRouter();
  const isKeyboardOpen = useIsKeyboardOpen();
  const { name, sets } = exercise;
  const doneCount = countDoneExercises(workout.exercises);
  const {
    form,
    currentIndex,
    isSaving,
    hasSaveFailed,
    editUnlessSaving,
    pressMainButton,
    chooseSet,
    completeCurrentSet,
  } = useSetLog(exercise, { onSaved });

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
              isCurrent={index === currentIndex}
              onPress={() => editUnlessSaving(() => chooseSet(index))}
            />
          ))}
        </View>
      </ScrollView>
      {currentIndex === -1 ? (
        <Button
          label="Elegir otro ejercicio"
          onPress={() => pressMainButton(() => router.back())}
        />
      ) : (
        <>
          <SetFields
            key={currentIndex}
            form={form}
            index={currentIndex}
            onEdit={editUnlessSaving}
          />
          {hasSaveFailed && (
            <ErrorMessage
              message="No se pudo guardar la serie. Inténtalo de nuevo."
              style={styles.saveError}
            />
          )}
          <Button
            label={`Completar serie ${currentIndex + 1}`}
            isLoading={isSaving}
            onPress={() => pressMainButton(completeCurrentSet)}
          />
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
  doneCount: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
  saveError: {
    textAlign: 'center',
  },
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
});
