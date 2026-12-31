import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { ErrorMessage } from './error-message';
import { colors, fonts, fontSizes, radii, spacing } from './theme';

type TextFieldProps = Omit<TextInputProps, 'accessibilityLabel' | 'style'> & {
  label: string;
  errorMessage?: string;
};

export function TextField({ label, errorMessage, ...inputProps }: TextFieldProps) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        {...inputProps}
        accessibilityLabel={label}
        style={[
          styles.input,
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
  multilineInput: {
    minHeight: 84,
    paddingVertical: spacing.medium,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '400',
    textAlignVertical: 'top',
  },
  inputWithError: {
    borderColor: colors.error,
  },
  errorMessage: {
    marginTop: spacing.extraSmall,
  },
});
