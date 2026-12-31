import { StyleSheet, Text, View } from 'react-native';

import { OptionSelector, colors, fonts, fontSizes } from '@/shared/ui';
import { WEIGHT_UNITS, type WeightUnit } from '@/shared/weight';

const OPTIONS = WEIGHT_UNITS.map((unit) => ({ value: unit, label: unit }));

type WeightUnitSelectorProps = {
  /** Undefined when the sets have different units. */
  value: WeightUnit | undefined;
  onChange: (unit: WeightUnit) => void;
};

export function WeightUnitSelector({ value, onChange }: WeightUnitSelectorProps) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>Unidad de peso</Text>
      <OptionSelector label="Unidad de peso" options={OPTIONS} value={value} onChange={onChange} />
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
});
