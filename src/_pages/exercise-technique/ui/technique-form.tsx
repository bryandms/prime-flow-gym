import { zodResolver } from '@hookform/resolvers/zod';
import { FormProvider, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';

import { TechniqueFields, techniqueSchema, toTechniqueInput } from '@/entities/exercise';
import { colors, fonts, fontSizes, spacing } from '@/shared/ui';

import type { SavedTechnique } from '../api/find-technique';

export function TechniqueForm({ technique }: { technique: SavedTechnique }) {
  const form = useForm({
    resolver: zodResolver(techniqueSchema),
    defaultValues: toTechniqueInput(technique),
  });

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
