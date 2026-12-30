import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ScreenHeader, TextField, colors, spacing } from '@/shared/ui';

import { useExerciseDraft } from '../model/exercise-draft';
import { nameSchema } from '../model/name-schema';

export function NewExerciseScreen() {
  const router = useRouter();
  const { routineId, setName, setsForm } = useExerciseDraft();
  const { control, handleSubmit } = useForm({
    resolver: zodResolver(nameSchema),
    defaultValues: { name: '' },
  });

  const submit = handleSubmit(({ name }) => {
    setName(name);
    setsForm.clearErrors('root');
    router.push({
      pathname: '/routines/[id]/exercises/new/sets',
      params: { id: routineId },
    });
  });

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Nuevo ejercicio" onBack={() => router.back()} />
      <KeyboardAvoidingView behavior="padding" style={styles.content}>
        <View style={styles.content}>
          <Controller
            control={control}
            name="name"
            render={({ field, fieldState }) => (
              <TextField
                label="Nombre"
                autoFocus
                errorMessage={fieldState.error?.message}
                onBlur={field.onBlur}
                onChangeText={field.onChange}
                onSubmitEditing={() => submit()}
                returnKeyType="next"
                value={field.value}
              />
            )}
          />
        </View>
        <Button label="Continuar" onPress={submit} />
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
  content: {
    flex: 1,
  },
});
