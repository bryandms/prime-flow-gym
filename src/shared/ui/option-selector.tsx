import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, fontSizes, opacities, radii, spacing } from './theme';

type OptionSelectorProps<Value extends string> = {
  label: string;
  options: readonly { value: Value; label: string }[];
  /** Undefined when none is selected. */
  value: Value | undefined;
  /**
   * The options grow to fill the row. Next to another element of the same row, they would leave no
   * room for it.
   */
  fillsRow?: boolean;
  onChange: (value: Value) => void;
};

export function OptionSelector<Value extends string>({
  label,
  options,
  value,
  fillsRow = false,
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
              fillsRow && styles.growingOption,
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
  option: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 44,
    minHeight: 44,
    borderRadius: radii.tiny,
  },
  growingOption: {
    flexGrow: 1,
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
