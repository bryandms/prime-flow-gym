import { Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from './button';
import { ErrorMessage } from './error-message';
import { colors, fonts, fontSizes, radii, spacing } from './theme';

type ConfirmationPanelProps = {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  /** While it runs, the panel cannot be closed. */
  isRunning: boolean;
  errorMessage?: string;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Asks at the bottom of the screen, over it, before doing something. */
export function ConfirmationPanel({
  title,
  message,
  confirmLabel,
  cancelLabel,
  isRunning,
  errorMessage,
  onConfirm,
  onCancel,
}: ConfirmationPanelProps) {
  const insets = useSafeAreaInsets();

  function cancelUnlessRunning() {
    if (!isRunning) onCancel();
  }

  return (
    <Modal
      animationType="fade"
      navigationBarTranslucent
      onRequestClose={cancelUnlessRunning}
      statusBarTranslucent
      transparent
    >
      <View style={styles.backdrop}>
        <View
          accessibilityViewIsModal
          style={[styles.panel, { paddingBottom: spacing.extraLarge + insets.bottom }]}
        >
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          <Text style={styles.message}>{message}</Text>
          {errorMessage !== undefined && <ErrorMessage message={errorMessage} />}
          <Button label={confirmLabel} isLoading={isRunning} onPress={onConfirm} />
          <Button label={cancelLabel} variant="plain" onPress={cancelUnlessRunning} />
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
