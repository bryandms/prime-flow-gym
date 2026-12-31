import { StyleSheet, Text } from 'react-native';

import { colors, fonts, fontSizes, spacing } from './theme';

/** Goes under a list that has content, about what is still missing. */
export function FooterMessage({ message }: { message: string }) {
  return <Text style={styles.message}>{message}</Text>;
}

const styles = StyleSheet.create({
  message: {
    paddingBottom: spacing.extraLarge,
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    textAlign: 'center',
  },
});
