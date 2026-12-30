import { StyleSheet, Text, View } from 'react-native';

import {
  PlatesBar,
  countCompletedSets,
  countDoneExercises,
  type Workout,
} from '@/entities/workout';
import { colors, fonts, fontSizes, spacing } from '@/shared/ui';

export function WorkoutResults({ workout }: { workout: Workout }) {
  const { exercises } = workout;
  const doneCount = countDoneExercises(exercises);
  const notDoneCount = exercises.length - doneCount;
  const setCount = exercises.reduce((total, exercise) => total + countCompletedSets(exercise), 0);

  return (
    <View style={styles.content}>
      <PlatesBar workout={workout} />
      <View>
        <Result
          count={doneCount}
          label={doneCount === 1 ? 'ejercicio completado' : 'ejercicios completados'}
        />
        {notDoneCount > 0 && (
          <Result
            count={notDoneCount}
            label={notDoneCount === 1 ? 'ejercicio sin completar' : 'ejercicios sin completar'}
          />
        )}
        <Result count={setCount} label={setCount === 1 ? 'serie realizada' : 'series realizadas'} />
      </View>
      <Text style={styles.savedNotice}>Guardado en este teléfono.</Text>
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
  savedNotice: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
});
