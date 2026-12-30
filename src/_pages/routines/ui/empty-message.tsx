import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, fontSizes, spacing } from '@/shared/ui';

type EmptyMessageProps = { message: string; children?: ReactNode };

/** Takes the place of the list. The children are what the user can do about it. */
export function EmptyMessage({ message, children }: EmptyMessageProps) {
  return (
    <View style={styles.content}>
      <Text style={styles.message}>{message}</Text>
      {children}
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
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    textAlign: 'center',
  },
});
