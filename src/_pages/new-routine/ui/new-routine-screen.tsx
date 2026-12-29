import { zodResolver } from '@hookform/resolvers/zod';
import { usePreventRemove, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  ErrorMessage,
  IconButton,
  colors,
  fonts,
  fontSizes,
  radii,
  spacing,
} from '@/shared/ui';

import { saveRoutine } from '../api/save-routine';
import { newRoutineSchema, type NewRoutine } from '../model/new-routine-schema';

export function NewRoutineScreen() {
  const router = useRouter();
  const database = useSQLiteContext();
  const {
    control,
    formState: { errors, isSubmitting, isSubmitSuccessful },
    handleSubmit,
    setError,
  } = useForm({
    resolver: zodResolver(newRoutineSchema),
    defaultValues: { name: '' },
  });
  const isSaving = isSubmitting || isSubmitSuccessful;
  const disablePrevention = usePreventRemove(isSubmitting, () => {});

  async function saveAndReturn({ name }: NewRoutine) {
    try {
      await saveRoutine(database, name);
    } catch {
      setError('root', { message: 'No se pudo guardar la rutina. Inténtalo de nuevo.' });
      return;
    }
    disablePrevention();
    router.back();
  }

  const submit = handleSubmit(saveAndReturn);

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView behavior="padding" style={styles.content}>
        <View style={styles.header}>
          <IconButton icon="chevron-left" label="Volver" onPress={() => router.back()} />
          <Text accessibilityRole="header" style={styles.title}>
            Nueva rutina
          </Text>
        </View>
        <View style={styles.form}>
          <Text style={styles.label}>Nombre</Text>
          <Controller
            control={control}
            name="name"
            render={({ field, fieldState }) => (
              <>
                <TextInput
                  accessibilityLabel="Nombre"
                  autoFocus
                  onBlur={field.onBlur}
                  onChangeText={field.onChange}
                  onSubmitEditing={() => {
                    if (!isSaving) submit();
                  }}
                  returnKeyType="done"
                  style={[styles.input, fieldState.error && styles.inputWithError]}
                  value={field.value}
                />
                {fieldState.error && (
                  <ErrorMessage message={fieldState.error.message} style={styles.fieldError} />
                )}
              </>
            )}
          />
        </View>
        {errors.root && <ErrorMessage message={errors.root.message} style={styles.saveError} />}
        <Button
          label={isSaving ? 'Guardando…' : 'Guardar rutina'}
          isLoading={isSaving}
          onPress={submit}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.extraLarge,
    paddingTop: spacing.small,
    paddingBottom: spacing.extraLarge,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.tiny,
    minHeight: 52,
    marginLeft: -12,
    marginBottom: spacing.medium,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
  form: {
    flex: 1,
  },
  label: {
    marginBottom: spacing.extraSmall,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    fontWeight: '700',
  },
  input: {
    minHeight: 56,
    paddingHorizontal: spacing.large,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.small,
    backgroundColor: colors.surface,
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.input,
    fontWeight: '700',
  },
  inputWithError: {
    borderColor: colors.error,
  },
  fieldError: {
    marginTop: spacing.extraSmall,
  },
  saveError: {
    marginBottom: spacing.medium,
    textAlign: 'center',
  },
});
