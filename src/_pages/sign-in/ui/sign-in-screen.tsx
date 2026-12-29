import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { StyleSheet, Text, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getSupabaseClient } from '@/shared/auth';
import { Button, ErrorMessage, colors, fonts, fontSizes, radii, spacing } from '@/shared/ui';

import { credentialsSchema, type Credentials } from '../model/credentials-schema';
import { signInErrorMessage } from '../model/sign-in-error-message';

export function SignInScreen() {
  const {
    control,
    formState: { errors, isSubmitting },
    handleSubmit,
    setError,
  } = useForm({
    resolver: zodResolver(credentialsSchema),
    defaultValues: { email: '', password: '' },
  });

  async function signIn(credentials: Credentials) {
    try {
      const { error } = await getSupabaseClient().auth.signInWithPassword(credentials);
      if (error) throw error;
    } catch (error) {
      setError('root', { message: signInErrorMessage(error) });
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        PrimeFlow Gym
      </Text>
      <Text style={styles.label}>Correo</Text>
      <Controller
        control={control}
        name="email"
        render={({ field, fieldState }) => (
          <>
            <TextInput
              accessibilityLabel="Correo"
              onBlur={field.onBlur}
              onChangeText={field.onChange}
              style={[styles.input, fieldState.error && styles.inputWithError]}
              value={field.value}
            />
            {fieldState.error && <ErrorMessage message={fieldState.error.message} />}
          </>
        )}
      />
      <Text style={styles.label}>Contraseña</Text>
      <Controller
        control={control}
        name="password"
        render={({ field, fieldState }) => (
          <>
            <TextInput
              accessibilityLabel="Contraseña"
              onBlur={field.onBlur}
              onChangeText={field.onChange}
              secureTextEntry
              style={[styles.input, fieldState.error && styles.inputWithError]}
              value={field.value}
            />
            {fieldState.error && <ErrorMessage message={fieldState.error.message} />}
          </>
        )}
      />
      {errors.root && <ErrorMessage message={errors.root.message} style={styles.signInError} />}
      <Button
        label={isSubmitting ? 'Entrando…' : 'Entrar'}
        isLoading={isSubmitting}
        onPress={handleSubmit(signIn)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: spacing.medium,
    padding: spacing.extraLarge,
    backgroundColor: colors.background,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
  label: {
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
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
  inputWithError: {
    borderColor: colors.error,
  },
  signInError: {
    textAlign: 'center',
  },
});
