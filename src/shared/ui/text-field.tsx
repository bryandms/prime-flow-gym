import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { ErrorMessage } from './error-message';
import { colors, fonts, fontSizes, radii, spacing } from './theme';

type TextFieldProps = Omit<TextInputProps, 'accessibilityLabel' | 'style'> & {
  label: string;
  errorMessage?: string;
  /** For a long text in a single line, such as a link. */
  hasBodyText?: boolean;
};

export function TextField({
  label,
  errorMessage,
  hasBodyText = false,
  ...inputProps
}: TextFieldProps) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...inputProps}
        accessibilityLabel={label}
        style={[
          styles.input,
          (hasBodyText || inputProps.multiline) && styles.bodyText,
          inputProps.multiline && styles.multilineInput,
          errorMessage !== undefined && styles.inputWithError,
        ]}
      />
      {errorMessage !== undefined && (
        <ErrorMessage message={errorMessage} style={styles.errorMessage} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    marginBottom: spacing.extraSmall,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    fontWeight: '700',
  },
  input: {
    minHeight: 56,
    paddingHorizontal: spacing.large,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.small,
    backgroundColor: colors.surface,
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.input,
    fontWeight: '700',
  },
  bodyText: {
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '400',
  },
  multilineInput: {
    minHeight: 84,
    paddingVertical: spacing.medium,
    textAlignVertical: 'top',
  },
  inputWithError: {
    borderColor: colors.error,
  },
  errorMessage: {
    marginTop: spacing.extraSmall,
  },
});
