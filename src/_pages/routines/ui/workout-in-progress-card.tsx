import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { ElapsedTime, PlatesBar, type Workout } from '@/entities/workout';
import { Button, colors, fonts, fontSizes, radii, spacing } from '@/shared/ui';

export function WorkoutInProgressCard({ workout }: { workout: Workout }) {
  const router = useRouter();

  return (
    <View style={styles.content}>
      <View style={styles.card}>
        <View style={styles.heading}>
          <Text style={styles.name}>{workout.routineName}</Text>
          <ElapsedTime workout={workout} prefix="En curso, " style={styles.time} />
        </View>
        <PlatesBar workout={workout} />
        <Button
          label="Continuar entrenamiento"
          onPress={() => router.push({ pathname: '/workouts/[id]', params: { id: workout.id } })}
        />
      </View>
      <Text style={styles.hint}>Finaliza o descarta este entrenamiento para iniciar otro.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.medium,
    marginBottom: spacing.medium,
  },
  card: {
    gap: spacing.medium,
    padding: spacing.large,
    borderWidth: 2,
    borderColor: colors.accent,
    borderRadius: radii.large,
    backgroundColor: colors.surface,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.small,
  },
  name: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.heading,
    fontWeight: '700',
  },
  time: {
    color: colors.lightAccent,
    fontSize: fontSizes.small,
  },
  hint: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
});
