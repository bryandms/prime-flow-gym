import { zodResolver } from '@hookform/resolvers/zod';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  Image,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import logo from '@/assets/logo.png';
import { getSupabaseClient } from '@/shared/auth';
import { forgetRecovery, useHasPendingChanges } from '@/shared/sync';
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

import { credentialsSchema, type Credentials } from '../model/credentials-schema';
import { signInErrorMessage } from '../model/sign-in-error-message';

export function SignInScreen() {
  const database = useSQLiteContext();
  const hasPendingChanges = useHasPendingChanges();
  const passwordInputRef = useRef<TextInputInstance>(null);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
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
      // A phone restored from an Android backup says it was recovered, but may miss routines.
      await forgetRecovery(database);
      const { error } = await getSupabaseClient().auth.signInWithPassword(credentials);
      if (error) throw error;
    } catch (error) {
      setError('root', { message: signInErrorMessage(error) });
    }
  }

  const submit = handleSubmit(signIn);

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView behavior="padding" style={styles.keyboardArea}>
        <View style={styles.content}>
          <ScrollView
            contentContainerStyle={styles.form}
            keyboardShouldPersistTaps="handled"
            style={styles.scroll}
          >
            <Image aria-hidden source={logo} style={styles.logo} testID="logo" />
            <View style={styles.heading}>
              <Text accessibilityRole="header" style={styles.title}>
                PrimeFlow Gym
              </Text>
              <Text style={styles.introduction}>
                Entra una vez. Después puedes entrenar sin conexión.
              </Text>
              {hasPendingChanges && (
                <Text style={styles.notice}>
                  Tus datos siguen en este teléfono, con cambios sin sincronizar. Entra para
                  subirlos o para cerrar sesión.
                </Text>
              )}
            </View>
            <Text style={styles.label}>Correo</Text>
            <Controller
              control={control}
              name="email"
              render={({ field, fieldState }) => (
                <>
                  <TextInput
                    accessibilityLabel="Correo"
                    autoCapitalize="none"
                    autoComplete="email"
                    autoCorrect={false}
                    keyboardType="email-address"
                    onBlur={field.onBlur}
                    onChangeText={field.onChange}
                    onSubmitEditing={() => passwordInputRef.current?.focus()}
                    returnKeyType="next"
                    style={[styles.input, fieldState.error && styles.inputWithError]}
                    submitBehavior="submit"
                    value={field.value}
                  />
                  {fieldState.error && <ErrorMessage message={fieldState.error.message} />}
                </>
              )}
            />
            <Text style={[styles.label, styles.passwordLabel]}>Contraseña</Text>
            <Controller
              control={control}
              name="password"
              render={({ field, fieldState }) => (
                <>
                  <View>
                    <TextInput
                      ref={passwordInputRef}
                      accessibilityLabel="Contraseña"
                      autoCapitalize="none"
                      autoComplete="current-password"
                      autoCorrect={false}
                      onBlur={field.onBlur}
                      onChangeText={field.onChange}
                      onSubmitEditing={() => {
                        if (!isSubmitting) submit();
                      }}
                      returnKeyType="done"
                      secureTextEntry={!isPasswordVisible}
                      style={[
                        styles.input,
                        styles.passwordInput,
                        fieldState.error && styles.inputWithError,
                      ]}
                      value={field.value}
                    />
                    <View style={styles.passwordToggle}>
                      <IconButton
                        icon={isPasswordVisible ? 'eye-off' : 'eye'}
                        label={isPasswordVisible ? 'Ocultar contraseña' : 'Ver contraseña'}
                        onPress={() => setIsPasswordVisible(!isPasswordVisible)}
                      />
                    </View>
                  </View>
                  {fieldState.error && <ErrorMessage message={fieldState.error.message} />}
                </>
              )}
            />
          </ScrollView>
          {errors.root && <ErrorMessage message={errors.root.message} style={styles.signInError} />}
          <Button
            label={isSubmitting ? 'Entrando…' : 'Entrar'}
            isLoading={isSubmitting}
            onPress={submit}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  keyboardArea: {
    flex: 1,
  },
  // Separate from the keyboard area, which replaces its own bottom padding.
  content: {
    flex: 1,
    gap: spacing.extraLarge,
    paddingHorizontal: spacing.extraLarge,
    paddingBottom: spacing.extraLarge,
  },
  // Takes only the height it needs, and shrinks so the keyboard never covers the button.
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  form: {
    gap: spacing.extraSmall,
    paddingTop: 64,
  },
  logo: {
    width: 96,
    height: 96,
  },
  heading: {
    gap: spacing.small,
    marginTop: 32,
    marginBottom: spacing.extraLarge,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.display,
    fontWeight: '700',
  },
  introduction: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
  notice: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
  label: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    fontWeight: '700',
  },
  passwordLabel: {
    marginTop: spacing.small,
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
  passwordInput: {
    paddingRight: 60,
  },
  passwordToggle: {
    position: 'absolute',
    top: spacing.tiny,
    right: spacing.tiny,
  },
  inputWithError: {
    borderColor: colors.error,
  },
  signInError: {
    textAlign: 'center',
  },
});
