import { StyleSheet } from 'react-native';

import { ErrorMessage } from '@/shared/ui';

import type { StopwatchControls } from '../model/use-stopwatch';

const MESSAGES = {
  busy: 'Ya hay un cronómetro en marcha.',
  change: 'No se pudo cambiar el cronómetro. Inténtalo de nuevo.',
  save: 'No se pudo guardar la serie. Inténtalo de nuevo.',
};

export function StopwatchError({ controls: { failure } }: { controls: StopwatchControls }) {
  if (!failure) return null;

  return <ErrorMessage message={MESSAGES[failure]} style={styles.error} />;
}

const styles = StyleSheet.create({
  error: {
    textAlign: 'center',
  },
});
