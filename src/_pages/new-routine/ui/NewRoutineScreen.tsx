import { Lucide } from '@react-native-vector-icons/lucide';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { saveRoutine } from '../api/saveRoutine';

export function NewRoutineScreen() {
  const router = useRouter();
  const database = useSQLiteContext();
  const [name, setName] = useState('');

  async function saveAndReturn() {
    await saveRoutine(database, name);
    router.back();
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView behavior="padding" style={styles.content}>
        <View style={styles.header}>
          <Pressable
            accessibilityLabel="Volver"
            accessibilityRole="button"
            onPress={() => router.back()}
            style={styles.backButton}
          >
            <Lucide color={colors.text} name="chevron-left" size={24} />
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>
            Nueva rutina
          </Text>
        </View>
        <View style={styles.form}>
          <Text style={styles.label}>Nombre</Text>
          <TextInput
            accessibilityLabel="Nombre"
            autoFocus
            onChangeText={setName}
            style={styles.input}
            value={name}
          />
        </View>
        <Button label="Guardar rutina" onPress={saveAndReturn} />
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
    height: 52,
    marginLeft: -12,
    marginBottom: spacing.medium,
  },
  backButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 44,
    height: 44,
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
    height: 56,
    paddingHorizontal: spacing.large,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.input,
    fontWeight: '700',
  },
});
