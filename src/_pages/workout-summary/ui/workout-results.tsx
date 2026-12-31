import { StyleSheet, Text, View } from 'react-native';

import {
  PlatesBar,
  countDoneExercises,
  countSkippedExercises,
  countWorkoutSets,
  type Workout,
} from '@/entities/workout';
import { SyncNotice } from '@/shared/sync';
import { colors, fonts, fontSizes, spacing } from '@/shared/ui';

export function WorkoutResults({ workout }: { workout: Workout }) {
  const { exercises } = workout;
  const doneCount = countDoneExercises(exercises);
  const skippedCount = countSkippedExercises(exercises);
  const notDoneCount = exercises.length - doneCount - skippedCount;
  const setCount = countWorkoutSets(exercises);

  return (
    <View style={styles.content}>
      <PlatesBar workout={workout} />
      <View>
        <Result
          count={doneCount}
          label={doneCount === 1 ? 'ejercicio completado' : 'ejercicios completados'}
        />
        {skippedCount > 0 && (
          <Result
            count={skippedCount}
            label={skippedCount === 1 ? 'ejercicio omitido' : 'ejercicios omitidos'}
          />
        )}
        {notDoneCount > 0 && (
          <Result
            count={notDoneCount}
            label={notDoneCount === 1 ? 'ejercicio sin completar' : 'ejercicios sin completar'}
          />
        )}
        <Result count={setCount} label={setCount === 1 ? 'serie realizada' : 'series realizadas'} />
      </View>
      <SyncNotice />
    </View>
  );
}

type ResultProps = { count: number; label: string };

function Result({ count, label }: ResultProps) {
  return (
    <View accessible accessibilityLabel={`${count} ${label}`} style={styles.result}>
      <Text style={styles.count}>{count}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.large,
    paddingHorizontal: spacing.extraLarge,
    paddingTop: spacing.huge,
  },
  result: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.medium,
    paddingVertical: spacing.small,
    borderTopWidth: 1,
    borderTopColor: colors.raisedSurface,
  },
  count: {
    minWidth: 64,
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.display,
    fontWeight: '700',
  },
  label: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
});
