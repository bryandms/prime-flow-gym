import { Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, ErrorMessage, colors, fonts, fontSizes, radii, spacing } from '@/shared/ui';

type DeletePanelProps = {
  routineName: string;
  isDeleting: boolean;
  hasFailed: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export function DeletePanel({
  routineName,
  isDeleting,
  hasFailed,
  onConfirm,
  onCancel,
}: DeletePanelProps) {
  const insets = useSafeAreaInsets();

  function cancelUnlessDeleting() {
    if (!isDeleting) onCancel();
  }

  return (
    <Modal
      animationType="fade"
      navigationBarTranslucent
      onRequestClose={cancelUnlessDeleting}
      statusBarTranslucent
      transparent
    >
      <View style={styles.backdrop}>
        <View
          accessibilityViewIsModal
          style={[styles.panel, { paddingBottom: spacing.extraLarge + insets.bottom }]}
        >
          <Text accessibilityRole="header" style={styles.title}>
            {`¿Eliminar ${routineName}?`}
          </Text>
          <Text style={styles.message}>No podrás recuperarla.</Text>
          {hasFailed && (
            <ErrorMessage message="No se pudo eliminar la rutina. Inténtalo de nuevo." />
          )}
          <Button label="Eliminar rutina" isLoading={isDeleting} onPress={onConfirm} />
          <Button label="Cancelar" variant="plain" onPress={cancelUnlessDeleting} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: colors.backdrop,
  },
  panel: {
    gap: spacing.large,
    paddingHorizontal: spacing.extraLarge,
    paddingTop: spacing.huge,
    borderTopLeftRadius: radii.extraLarge,
    borderTopRightRadius: radii.extraLarge,
    backgroundColor: colors.surface,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.panelTitle,
    fontWeight: '700',
  },
  message: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
});
