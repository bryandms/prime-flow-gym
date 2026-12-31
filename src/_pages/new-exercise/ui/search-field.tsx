import { Lucide } from '@react-native-vector-icons/lucide';
import { StyleSheet, TextInput, View } from 'react-native';

import { colors, fonts, fontSizes, radii, spacing } from '@/shared/ui';

type SearchFieldProps = { label: string; value: string; onChangeText: (text: string) => void };

export function SearchField({ label, value, onChangeText }: SearchFieldProps) {
  return (
    <View style={styles.field}>
      <Lucide color={colors.mutedText} name="search" size={20} />
      <TextInput
        accessibilityLabel={label}
        autoCorrect={false}
        onChangeText={onChangeText}
        placeholder={label}
        placeholderTextColor={colors.mutedText}
        returnKeyType="search"
        style={styles.input}
        value={value}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
    paddingHorizontal: spacing.large,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.small,
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    minHeight: 56,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
});
