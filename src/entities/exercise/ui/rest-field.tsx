import { useController, type Control } from 'react-hook-form';
import { StyleSheet, Text, View } from 'react-native';

import { formatTime } from '@/shared/date';
import { IconButton, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import type { SetsInput, SetsValues } from '../model/sets-schema';
import { decreaseRest, increaseRest } from '../model/step-rest';

type RestFieldProps = {
  control: Control<SetsInput, unknown, SetsValues>;
  /** Runs the change of the field, or ignores it when it cannot change. */
  onEdit: (edit: () => void) => void;
};

export function RestField({ control, onEdit }: RestFieldProps) {
  const { field } = useController({ control, name: 'restSeconds' });
  const seconds = field.value ?? null;

  return (
    <View style={styles.row}>
      <Text style={styles.label}>Descanso</Text>
      <IconButton
        icon="minus"
        label="Menos descanso"
        variant="filled"
        onPress={() => onEdit(() => field.onChange(decreaseRest(seconds)))}
      />
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.value, seconds === null ? styles.noRest : styles.time]}
      >
        {seconds === null ? 'Sin descanso' : formatTime(seconds)}
      </Text>
      <IconButton
        icon="plus"
        label="Más descanso"
        variant="filled"
        onPress={() => onEdit(() => field.onChange(increaseRest(seconds)))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
  },
  label: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
  // Both texts fit, so the buttons do not move when it changes.
  value: {
    minWidth: 104,
    textAlign: 'center',
  },
  time: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.heading,
    fontWeight: '700',
  },
  noRest: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
});
