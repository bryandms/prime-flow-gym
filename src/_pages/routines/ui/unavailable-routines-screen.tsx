import { useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader, colors, spacing } from '@/shared/ui';

import { useRoutines } from '../model/use-routines';
import { EmptyMessage } from './empty-message';
import { RoutineList } from './routine-list';

export function UnavailableRoutinesScreen() {
  const router = useRouter();
  const loadedRoutines = useRoutines({ isAvailable: false });

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="No disponibles" onBack={() => router.back()} />
      <RoutineList
        loadedRoutines={loadedRoutines}
        emptyState={<EmptyMessage message="Todas tus rutinas están disponibles." />}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: spacing.extraLarge,
    paddingTop: spacing.small,
    backgroundColor: colors.background,
  },
});
