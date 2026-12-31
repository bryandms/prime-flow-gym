import { StyleSheet } from 'react-native';

import { ErrorMessage } from '@/shared/ui';

import type { RestTimer } from '../model/use-rest-timer';

/** Goes above the rest, or above the open set if it could not start. */
export function RestError({ restTimer }: { restTimer: RestTimer }) {
  if (!restTimer.hasFailed) return null;

  return (
    <ErrorMessage
      message="No se pudo cambiar el descanso. Inténtalo de nuevo."
      style={styles.error}
    />
  );
}

const styles = StyleSheet.create({
  error: {
    textAlign: 'center',
  },
});
