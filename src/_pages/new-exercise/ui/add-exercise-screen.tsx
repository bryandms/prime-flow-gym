import { FlashList } from '@shopify/flash-list';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { KeyboardAvoidingView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DeletedRoutineMessage } from '@/entities/routine';
import { Button, ScreenHeader, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { useRoutine } from '../model/use-routine';
import { useSavedExercises } from '../model/use-saved-exercises';
import { SavedExerciseRow } from './saved-exercise-row';

export function AddExerciseScreen() {
  const { id: routineId } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { routineName, isRoutineDeleted } = useRoutine(routineId);
  const { exercises } = useSavedExercises();

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title={routineName} onBack={() => router.back()} />
      {isRoutineDeleted ? (
        <DeletedRoutineMessage />
      ) : (
        <KeyboardAvoidingView behavior="padding" style={styles.content}>
          <Text accessibilityRole="header" style={styles.title}>
            Agregar ejercicio
          </Text>
          <Button
            label="Crear ejercicio nuevo"
            icon="plus"
            variant="secondary"
            onPress={() =>
              router.push({
                pathname: '/routines/[id]/exercises/new',
                params: { id: routineId },
              })
            }
          />
          <View style={styles.list}>
            <FlashList
              data={exercises}
              keyExtractor={(exercise) => exercise.id}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item: exercise }) => (
                <SavedExerciseRow
                  exercise={exercise}
                  onPress={() =>
                    router.push({
                      pathname: '/routines/[id]/exercises/reuse/[exerciseId]',
                      params: { id: routineId, exerciseId: exercise.id },
                    })
                  }
                />
              )}
            />
          </View>
        </KeyboardAvoidingView>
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
    flex: 1,
    gap: spacing.medium,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
  list: {
    flex: 1,
  },
});
