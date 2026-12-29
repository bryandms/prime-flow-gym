import { StyleSheet, View } from 'react-native';

import { Button } from './button';
import { ErrorMessage } from './error-message';
import { fontSizes, spacing } from './theme';

type LoadErrorProps = { message: string; onRetry: () => void };

export function LoadError({ message, onRetry }: LoadErrorProps) {
  return (
    <View style={styles.content}>
      <ErrorMessage message={message} style={styles.message} />
      <Button label="Reintentar" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.extraLarge,
  },
  message: {
    fontSize: fontSizes.body,
    textAlign: 'center',
  },
});
