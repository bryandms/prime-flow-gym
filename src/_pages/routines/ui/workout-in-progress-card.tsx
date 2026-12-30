import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button, colors, fonts, fontSizes, radii, spacing } from '@/shared/ui';

import type { WorkoutInProgress } from '../api/find-workout-in-progress';

export function WorkoutInProgressCard({ workout }: { workout: WorkoutInProgress }) {
  const router = useRouter();

  return (
    <View style={styles.card}>
      <Text style={styles.name}>{workout.routineName}</Text>
      <Button
        label="Continuar entrenamiento"
        onPress={() => router.push({ pathname: '/workouts/[id]', params: { id: workout.id } })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.medium,
    marginBottom: spacing.medium,
    padding: spacing.large,
    borderWidth: 2,
    borderColor: colors.accent,
    borderRadius: radii.large,
    backgroundColor: colors.surface,
  },
  name: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.heading,
    fontWeight: '700',
  },
});
