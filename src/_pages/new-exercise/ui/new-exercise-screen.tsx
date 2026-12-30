import { useLocalSearchParams, useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ScreenHeader, TextField, colors, spacing } from '@/shared/ui';

export function NewExerciseScreen() {
  const router = useRouter();
  const { id, routineName } = useLocalSearchParams<{ id: string; routineName: string }>();
  const { control, handleSubmit } = useForm({ defaultValues: { name: '' } });

  const submit = handleSubmit(({ name }) =>
    router.push({
      pathname: '/routines/[id]/exercises/new-sets',
      params: { id, routineName, exerciseName: name },
    }),
  );

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Nuevo ejercicio" onBack={() => router.back()} />
      <KeyboardAvoidingView behavior="padding" style={styles.content}>
        <View style={styles.content}>
          <Controller
            control={control}
            name="name"
            render={({ field }) => (
              <TextField
                label="Nombre"
                autoFocus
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
