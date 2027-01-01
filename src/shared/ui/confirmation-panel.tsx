import { StyleSheet, Text } from 'react-native';

import { BottomPanel } from './bottom-panel';
import { Button } from './button';
import { ErrorMessage } from './error-message';
import { colors, fonts, fontSizes } from './theme';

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

/** Asks before doing something. */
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
  function cancelUnlessRunning() {
    if (!isRunning) onCancel();
  }

  return (
    <BottomPanel title={title} onClose={cancelUnlessRunning}>
      <Text style={styles.message}>{message}</Text>
      {errorMessage !== undefined && <ErrorMessage message={errorMessage} />}
      <Button label={confirmLabel} isLoading={isRunning} onPress={onConfirm} />
      <Button label={cancelLabel} variant="plain" onPress={cancelUnlessRunning} />
    </BottomPanel>
  );
}

const styles = StyleSheet.create({
  message: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
});
