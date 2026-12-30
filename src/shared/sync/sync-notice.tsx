import { StyleSheet, Text } from 'react-native';

import { useIsOffline } from '@/shared/network';
import { colors, fonts, fontSizes } from '@/shared/ui';

import { useHasBackupFailed } from './use-has-backup-failed';

/** Shows nothing when everything is backed up. */
export function SyncNotice() {
  const isOffline = useIsOffline();
  const hasBackupFailed = useHasBackupFailed();
  if (!isOffline && !hasBackupFailed) return null;

  return (
    <Text style={styles.notice}>
      {isOffline
        ? 'Sin conexión. Tus cambios están guardados en el teléfono.'
        : 'Hay cambios sin sincronizar.'}
    </Text>
  );
}

const styles = StyleSheet.create({
  notice: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
});
