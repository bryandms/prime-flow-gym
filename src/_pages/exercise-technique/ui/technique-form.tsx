import { zodResolver } from '@hookform/resolvers/zod';
import { usePreventRemove, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { FormProvider, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  TechniqueFields,
  techniqueSchema,
  toTechniqueInput,
  type Technique,
} from '@/entities/exercise';
import { Button, ErrorMessage, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import type { SavedTechnique } from '../api/find-technique';
import { saveTechnique } from '../api/save-technique';

export function TechniqueForm({ technique }: { technique: SavedTechnique }) {
  const router = useRouter();
  const database = useSQLiteContext();
  const form = useForm({
    resolver: zodResolver(techniqueSchema),
    defaultValues: toTechniqueInput(technique),
  });
  const { errors, isSubmitting, isSubmitSuccessful } = form.formState;
  const isSaving = isSubmitting || isSubmitSuccessful;
  const disablePrevention = usePreventRemove(isSubmitting, () => {});

  async function saveAndReturn(edited: Technique) {
    try {
      await saveTechnique(database, { ...edited, exerciseId: technique.exerciseId });
    } catch {
      form.setError('root', { message: 'No se pudo guardar la técnica. Inténtalo de nuevo.' });
      return;
    }
    disablePrevention();
    router.back();
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.keyboardArea}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
      >
        <View>
          <Text accessibilityRole="header" style={styles.title}>
            {technique.exerciseName}
          </Text>
          <Text style={styles.scope}>Los cambios se ven en todas las rutinas.</Text>
        </View>
        <FormProvider {...form}>
          <TechniqueFields />
        </FormProvider>
      </ScrollView>
      {errors.root && <ErrorMessage message={errors.root.message} style={styles.saveError} />}
      <Button
        label={isSaving ? 'Guardando…' : 'Guardar'}
        isLoading={isSaving}
        onPress={form.handleSubmit(saveAndReturn)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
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
  saveError: {
    marginBottom: spacing.medium,
    textAlign: 'center',
  },
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
  scope: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
});
