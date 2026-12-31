import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ExerciseType } from '@/shared/exercise-type';
import {
  Button,
  OptionSelector,
  ScreenHeader,
  TextField,
  colors,
  fonts,
  fontSizes,
  spacing,
} from '@/shared/ui';

import { useExerciseDraft } from '../model/exercise-draft';
import { TYPE_LABELS } from '../model/exercise-types';
import { nameSchema } from '../model/name-schema';

const TYPES = (['reps', 'time', 'cardio'] satisfies ExerciseType[]).map((type) => ({
  value: type,
  label: TYPE_LABELS[type],
}));

export function NewExerciseScreen() {
  const router = useRouter();
  const { routineId, setName, type, chooseType, setsForm } = useExerciseDraft();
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
        <View style={[styles.content, styles.fields]}>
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
          <View style={styles.type}>
            <Text style={styles.typeLabel}>Tipo</Text>
            <OptionSelector
              fillsRow
              label="Tipo"
              options={TYPES}
              value={type}
              onChange={chooseType}
            />
          </View>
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
  fields: {
    gap: spacing.medium,
  },
  type: {
    gap: spacing.extraSmall,
  },
  typeLabel: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    fontWeight: '700',
  },
});
