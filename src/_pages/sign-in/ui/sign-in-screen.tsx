import { Controller, useForm } from 'react-hook-form';
import { StyleSheet, Text, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getSupabaseClient } from '@/shared/auth';
import { Button, colors, fonts, fontSizes, radii, spacing } from '@/shared/ui';

type Credentials = { email: string; password: string };

export function SignInScreen() {
  const { control, handleSubmit } = useForm<Credentials>({
    defaultValues: { email: '', password: '' },
  });

  async function signIn(credentials: Credentials) {
    await getSupabaseClient().auth.signInWithPassword(credentials);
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
        render={({ field }) => (
          <TextInput
            accessibilityLabel="Correo"
            onBlur={field.onBlur}
            onChangeText={field.onChange}
            style={styles.input}
            value={field.value}
          />
        )}
      />
      <Text style={styles.label}>Contraseña</Text>
      <Controller
        control={control}
        name="password"
        render={({ field }) => (
          <TextInput
            accessibilityLabel="Contraseña"
            onBlur={field.onBlur}
            onChangeText={field.onChange}
            secureTextEntry
            style={styles.input}
            value={field.value}
          />
        )}
      />
      <Button label="Entrar" onPress={handleSubmit(signIn)} />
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
});
