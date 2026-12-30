import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useFieldArray, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SetTableHeader } from '@/entities/exercise';
import { Button, ScreenHeader, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { saveExercise } from '../api/save-exercise';
import { setsSchema, type SetsValues } from '../model/sets-schema';
import { SetFields } from './set-fields';

export function NewSetsScreen() {
  const router = useRouter();
  const database = useSQLiteContext();
  const { id, routineName, exerciseName } = useLocalSearchParams<{
    id: string;
    routineName: string;
    exerciseName: string;
  }>();
  const {
    control,
    formState: { isSubmitting, isSubmitSuccessful },
    handleSubmit,
  } = useForm({
    resolver: zodResolver(setsSchema),
    defaultValues: { sets: [{ reps: '', weight: '' }] },
  });
  const { fields, append } = useFieldArray({ control, name: 'sets' });
  const isSaving = isSubmitting || isSubmitSuccessful;

  async function saveAndReturn({ sets }: SetsValues) {
    await saveExercise(database, { routineId: id, name: exerciseName, sets });
    router.dismissTo({ pathname: '/routines/[id]', params: { id } });
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title={routineName} onBack={() => router.back()} />
      <KeyboardAvoidingView behavior="padding" style={styles.keyboardArea}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          style={styles.scroll}
        >
          <Text accessibilityRole="header" style={styles.title}>
            {exerciseName}
          </Text>
          <SetTableHeader weightLabel="Peso (opcional)" />
          {fields.map((field, index) => (
            <SetFields key={field.id} control={control} index={index} />
          ))}
          <Button
            label="Agregar serie"
            icon="plus"
            variant="secondary"
            onPress={() => append({ reps: '', weight: '' })}
          />
        </ScrollView>
        <Button
          label={isSaving ? 'Guardando…' : 'Listo'}
          isLoading={isSaving}
          onPress={handleSubmit(saveAndReturn)}
        />
      </KeyboardAvoidingView>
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
  keyboardArea: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  content: {
    gap: spacing.medium,
    paddingBottom: spacing.medium,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
});
