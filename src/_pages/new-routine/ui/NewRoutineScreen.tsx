import { Lucide } from '@react-native-vector-icons/lucide';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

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
            <Lucide color="#f5f5f2" name="chevron-left" size={24} />
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>
            Nueva rutina
          </Text>
        </View>
        <Text style={styles.label}>Nombre</Text>
        <TextInput
          accessibilityLabel="Nombre"
          autoFocus
          onChangeText={setName}
          style={styles.input}
          value={name}
        />
        <Pressable accessibilityRole="button" onPress={saveAndReturn} style={styles.saveButton}>
          <Text style={styles.saveButtonLabel}>Guardar rutina</Text>
        </Pressable>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#17191c',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 52,
    marginLeft: -12,
    marginBottom: 14,
  },
  backButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 44,
    height: 44,
  },
  title: {
    color: '#f5f5f2',
    fontFamily: 'Barlow',
    fontSize: 17,
    fontWeight: '700',
  },
  label: {
    marginBottom: 6,
    color: '#f5f5f2',
    fontFamily: 'Barlow',
    fontSize: 15,
    fontWeight: '700',
  },
  input: {
    height: 56,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#454a52',
    borderRadius: 12,
    backgroundColor: '#24272c',
    color: '#f5f5f2',
    fontFamily: 'Barlow Condensed',
    fontSize: 24,
    fontWeight: '700',
  },
  saveButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 64,
    marginTop: 'auto',
    borderRadius: 14,
    backgroundColor: '#ff7a1a',
  },
  saveButtonLabel: {
    color: '#1c0d02',
    fontFamily: 'Barlow',
    fontSize: 20,
    fontWeight: '700',
  },
});
