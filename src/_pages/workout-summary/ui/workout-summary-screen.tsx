import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DeletedWorkoutMessage, WorkoutLoadError, useWorkout } from '@/entities/workout';
import { Button, colors, spacing } from '@/shared/ui';

import { WorkoutDuration } from './workout-duration';
import { WorkoutResults } from './workout-results';

export function WorkoutSummaryScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { workout, hasLoadError, loadWorkout } = useWorkout(id);

  return (
    <SafeAreaView edges={['right', 'bottom', 'left']} style={styles.screen}>
      <View style={styles.content}>
        {hasLoadError && (
          <View style={styles.message}>
            <WorkoutLoadError onRetry={loadWorkout} />
          </View>
        )}
        {workout?.deletedAt && (
          <View style={styles.message}>
            <DeletedWorkoutMessage />
          </View>
        )}
        {workout?.finishedAt && !workout.deletedAt && (
          <ScrollView>
            <WorkoutDuration workout={workout} finishedAt={new Date(workout.finishedAt)} />
            <WorkoutResults workout={workout} />
          </ScrollView>
        )}
      </View>
      <View style={styles.footer}>
        <Button label="Listo" onPress={() => router.dismissTo('/')} />
      </View>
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
  },
  message: {
    flex: 1,
    paddingHorizontal: spacing.extraLarge,
  },
  footer: {
    padding: spacing.extraLarge,
  },
});
