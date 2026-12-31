import { StyleSheet, View } from 'react-native';

import { Button } from './button';
import { ErrorMessage } from './error-message';
import { fontSizes, spacing } from './theme';

type FooterErrorProps = { message: string; onRetry: () => void };

/** Goes under a list that has content but could not load the rest. */
export function FooterError({ message, onRetry }: FooterErrorProps) {
  return (
    <View style={styles.content}>
      <ErrorMessage message={message} style={styles.message} />
      <Button label="Reintentar" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: spacing.medium,
    paddingBottom: spacing.extraLarge,
  },
  message: {
    fontSize: fontSizes.body,
    textAlign: 'center',
  },
});
