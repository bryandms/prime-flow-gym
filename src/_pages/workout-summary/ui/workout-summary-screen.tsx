import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useWorkout } from '@/entities/workout';
import { Button, colors, spacing } from '@/shared/ui';

import { WorkoutDuration } from './workout-duration';
import { WorkoutResults } from './workout-results';

export function WorkoutSummaryScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { workout } = useWorkout(id);

  if (!workout?.finishedAt) return null;

  return (
    <SafeAreaView edges={['right', 'bottom', 'left']} style={styles.screen}>
      <ScrollView style={styles.scroll}>
        <WorkoutDuration workout={workout} finishedAt={new Date(workout.finishedAt)} />
        <WorkoutResults workout={workout} />
      </ScrollView>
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
  scroll: {
    flex: 1,
  },
  footer: {
    padding: spacing.extraLarge,
  },
});
