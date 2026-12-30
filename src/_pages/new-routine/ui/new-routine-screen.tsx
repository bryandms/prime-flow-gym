import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RoutineForm } from '@/entities/routine';
import { ScreenHeader, colors, spacing } from '@/shared/ui';

import { saveRoutine } from '../api/save-routine';

export function NewRoutineScreen() {
  const router = useRouter();
  const database = useSQLiteContext();

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Nueva rutina" onBack={() => router.back()} />
      <RoutineForm onSave={({ name }) => saveRoutine(database, name)} />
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
});
