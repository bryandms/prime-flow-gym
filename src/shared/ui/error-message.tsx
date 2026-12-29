import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';

import { colors, fonts, fontSizes } from './theme';

type ErrorMessageProps = { message?: string; style?: StyleProp<TextStyle> };

export function ErrorMessage({ message, style }: ErrorMessageProps) {
  return (
    <Text
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={[styles.message, style]}
    >
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  message: {
    color: colors.error,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
});
