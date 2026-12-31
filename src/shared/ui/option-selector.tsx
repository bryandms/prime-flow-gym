import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, fontSizes, opacities, radii, spacing } from './theme';

type OptionSelectorProps<Value extends string> = {
  label: string;
  options: readonly { value: Value; label: string }[];
  /** Undefined when none is selected. */
  value: Value | undefined;
  onChange: (value: Value) => void;
};

export function OptionSelector<Value extends string>({
  label,
  options,
  value,
  onChange,
}: OptionSelectorProps<Value>) {
  return (
    <View accessibilityLabel={label} accessibilityRole="radiogroup" style={styles.options}>
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityLabel={option.label}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.option,
              isSelected && styles.selectedOption,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.optionLabel, isSelected && styles.selectedOptionLabel]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  options: {
    flexDirection: 'row',
    gap: spacing.tiny,
    padding: spacing.tiny,
    borderRadius: radii.small,
    backgroundColor: colors.surface,
  },
  // Fills the row when the selector is wider than its options.
  option: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 44,
    minHeight: 44,
    borderRadius: radii.tiny,
  },
  selectedOption: {
    backgroundColor: colors.text,
  },
  optionLabel: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
  selectedOptionLabel: {
    color: colors.background,
  },
  pressed: {
    opacity: opacities.pressed,
  },
});
