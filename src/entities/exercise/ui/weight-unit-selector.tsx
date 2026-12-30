import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, fontSizes, opacities, radii, spacing } from '@/shared/ui';

import { WEIGHT_UNITS, type WeightUnit } from '../model/weight-unit';

type WeightUnitSelectorProps = {
  /** Undefined when the sets have different units. */
  value: WeightUnit | undefined;
  onChange: (unit: WeightUnit) => void;
};

export function WeightUnitSelector({ value, onChange }: WeightUnitSelectorProps) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>Unidad de peso</Text>
      <View
        accessibilityLabel="Unidad de peso"
        accessibilityRole="radiogroup"
        style={styles.options}
      >
        {WEIGHT_UNITS.map((unit) => {
          const isSelected = unit === value;
          return (
            <Pressable
              key={unit}
              accessibilityLabel={unit}
              accessibilityRole="radio"
              accessibilityState={{ checked: isSelected }}
              onPress={() => onChange(unit)}
              style={({ pressed }) => [
                styles.option,
                isSelected && styles.selectedOption,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.optionLabel, isSelected && styles.selectedOptionLabel]}>
                {unit}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  label: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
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
