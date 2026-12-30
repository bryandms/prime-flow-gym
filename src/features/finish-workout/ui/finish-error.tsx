import { StyleSheet } from 'react-native';

import { ErrorMessage, spacing } from '@/shared/ui';

import { FINISH_ERROR, type WorkoutFinish } from '../model/use-workout-finish';

/** The failure of a finish that needed no confirmation. The panel shows its own. */
export function FinishError({ workoutFinish }: { workoutFinish: WorkoutFinish }) {
  const { isConfirming, hasFailed } = workoutFinish;
  if (!hasFailed || isConfirming) return null;

  return <ErrorMessage message={FINISH_ERROR} style={styles.error} />;
}

const styles = StyleSheet.create({
  error: {
    marginBottom: spacing.medium,
    textAlign: 'center',
  },
});
