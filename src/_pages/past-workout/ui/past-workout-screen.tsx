import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  DeletedWorkoutMessage,
  WorkoutLoadError,
  countCompletedSets,
  describeIncident,
  describeSeconds,
  useWorkout,
  type FinishedWorkout,
  type WorkoutExercise,
} from '@/entities/workout';
import { describeDay } from '@/shared/date';
import { capitalize } from '@/shared/text';
import { Button, ScreenHeader, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { describeSets } from '../model/describe-sets';
import { DeleteWorkout } from './delete-workout';

export function PastWorkoutScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { workout, hasLoadError, loadWorkout } = useWorkout(id);

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title="Historial" onBack={() => router.back()} />
      {hasLoadError && <WorkoutLoadError onRetry={loadWorkout} />}
      {workout?.deletedAt && <DeletedWorkoutMessage />}
      {workout?.finishedAt && !workout.deletedAt && (
        <WorkoutDetail workout={{ ...workout, finishedAt: workout.finishedAt }} />
      )}
    </SafeAreaView>
  );
}

function WorkoutDetail({ workout }: { workout: FinishedWorkout }) {
  const router = useRouter();
  const day = capitalize(describeDay(new Date(workout.finishedAt)));

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View>
        <Text accessibilityRole="header" style={styles.title}>
          {workout.routineName}
        </Text>
        <Text style={styles.description}>{`${day}, ${describeSeconds(workout)}`}</Text>
      </View>
      <View>
        {workout.exercises.map((exercise) => (
          <ExerciseResult
            key={exercise.id}
            exercise={exercise}
            onCorrect={() =>
              router.push({
                pathname: '/history/[id]/exercises/[workoutExerciseId]',
                params: { id: workout.id, workoutExerciseId: exercise.id },
              })
            }
          />
        ))}
      </View>
      <Text style={styles.note}>Corregir este registro no cambia la rutina.</Text>
      <DeleteWorkout workoutId={workout.id} />
    </ScrollView>
  );
}

type ExerciseResultProps = { exercise: WorkoutExercise; onCorrect: () => void };

function ExerciseResult({ exercise, onCorrect }: ExerciseResultProps) {
  const { incident } = exercise;
  const showsSets = !incident || countCompletedSets(exercise) > 0;

  return (
    <View style={styles.exercise}>
      <View testID="exercise-result" style={styles.result}>
        <Text style={styles.name}>{exercise.name}</Text>
        {showsSets && <Text style={styles.description}>{describeSets(exercise)}</Text>}
        {incident && <Text style={styles.description}>{describeIncident(incident)}</Text>}
        {incident?.notes && <Text style={styles.description}>{incident.notes}</Text>}
      </View>
      <Button
        accessibilityLabel={`Corregir ${exercise.name}`}
        label="Corregir"
        variant="link"
        onPress={onCorrect}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: spacing.extraLarge,
    paddingTop: spacing.small,
    backgroundColor: colors.background,
  },
  content: {
    gap: spacing.medium,
    paddingBottom: spacing.extraLarge,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
  description: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
  exercise: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
    paddingVertical: spacing.medium,
    borderTopWidth: 1,
    borderTopColor: colors.raisedSurface,
  },
  result: {
    flex: 1,
    gap: spacing.tiny,
  },
  note: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
  name: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
});
