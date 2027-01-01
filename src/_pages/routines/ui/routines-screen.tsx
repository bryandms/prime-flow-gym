import { Lucide } from '@react-native-vector-icons/lucide';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SyncNotice } from '@/shared/sync';
import {
  Button,
  EmptyMessage,
  IconButton,
  colors,
  fonts,
  fontSizes,
  opacities,
  spacing,
} from '@/shared/ui';

import { useRoutines } from '../model/use-routines';
import { useWorkoutStart } from '../model/use-workout-start';
import { AppVersion } from './app-version';
import { RoutineList } from './routine-list';
import { SignOut } from './sign-out';
import { StartWorkout } from './start-workout';
import { WorkoutInProgressCard } from './workout-in-progress-card';

export function RoutinesScreen() {
  const loadedRoutines = useRoutines({ isAvailable: true });
  const {
    routines,
    workoutInProgress,
    unavailableCount,
    isRecovering,
    hasRecoveryError,
    hasLoadError,
    hasNextPageError,
    loadRoutines,
    retryLoading,
  } = loadedRoutines;
  const { startingRoutineId, failedRoutineId, startAndOpen } = useWorkoutStart({
    onStarted: loadRoutines,
  });
  const hasNoSavedRoutines = routines?.length === 0 && unavailableCount === 0;
  const showsError = hasLoadError || (hasNoSavedRoutines && hasRecoveryError) || hasNextPageError;
  const hasNoRoutines = hasNoSavedRoutines && !isRecovering && !hasRecoveryError;

  return (
    <SafeAreaView edges={['top', 'right', 'left']} style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" style={styles.title}>
            Tus rutinas
          </Text>
          <SignOut onFailed={retryLoading} />
          {routines && !hasNoRoutines && <AddRoutineButton />}
        </View>
        {!showsError && <SyncNotice />}
      </View>
      <RoutineList
        loadedRoutines={loadedRoutines}
        emptyState={
          hasNoRoutines ? <NoRoutines /> : <EmptyMessage message="No tienes rutinas disponibles." />
        }
        header={workoutInProgress && <WorkoutInProgressCard workout={workoutInProgress} />}
        renderAction={(routine) => (
          <StartWorkout
            routine={routine}
            canStart={!workoutInProgress}
            isStarting={startingRoutineId === routine.id}
            hasFailed={failedRoutineId === routine.id}
            onStart={() => startAndOpen(routine.id)}
          />
        )}
        footer={
          <>
            {routines && unavailableCount > 0 && (
              <UnavailableRoutinesLink count={unavailableCount} />
            )}
            <AppVersion />
          </>
        }
      />
    </SafeAreaView>
  );
}

function AddRoutineButton() {
  const router = useRouter();

  return (
    <IconButton
      icon="plus"
      label="Crear rutina"
      variant="filled"
      onPress={() => router.push('/routines/new')}
    />
  );
}

function NoRoutines() {
  const router = useRouter();

  return (
    <EmptyMessage message="Aún no tienes rutinas.">
      <Button label="Crear rutina" onPress={() => router.push('/routines/new')} />
    </EmptyMessage>
  );
}

function UnavailableRoutinesLink({ count }: { count: number }) {
  const router = useRouter();
  const label = `No disponibles (${count})`;

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={() => router.push('/routines/unavailable')}
      style={({ pressed }) => [styles.unavailableLink, pressed && styles.pressed]}
    >
      <Text style={styles.unavailableLabel}>{label}</Text>
      <Lucide color={colors.text} name="chevron-right" size={20} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: spacing.extraLarge,
    paddingTop: spacing.extraLarge,
    backgroundColor: colors.background,
  },
  header: {
    marginBottom: spacing.medium,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
  },
  title: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
  unavailableLink: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
  },
  unavailableLabel: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
  pressed: {
    opacity: opacities.pressed,
  },
});
