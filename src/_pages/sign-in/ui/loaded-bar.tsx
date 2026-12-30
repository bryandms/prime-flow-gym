import { StyleSheet, View } from 'react-native';

import { colors, radii, spacing } from '@/shared/ui';

/** Decorative drawing of plates on a bar, so screen readers skip it. */
export function LoadedBar() {
  return (
    <View aria-hidden style={styles.plates}>
      <View style={styles.bar} />
      <View style={[styles.plate, styles.donePlate]} />
      <View style={[styles.plate, styles.donePlate]} />
      <View style={[styles.plate, styles.donePlate]} />
      <View style={[styles.plate, styles.currentPlate]} />
      <View style={[styles.plate, styles.pendingPlate]} />
    </View>
  );
}

const styles = StyleSheet.create({
  plates: {
    flexDirection: 'row',
    gap: spacing.small,
    paddingHorizontal: spacing.extraLarge,
  },
  bar: {
    position: 'absolute',
    top: 33,
    right: 0,
    left: 0,
    height: 6,
    borderRadius: radii.tiny,
    backgroundColor: colors.bar,
  },
  plate: {
    flex: 1,
    height: 72,
    borderRadius: radii.tiny,
  },
  donePlate: {
    backgroundColor: colors.text,
  },
  currentPlate: {
    borderWidth: 3,
    borderColor: colors.accent,
    backgroundColor: colors.background,
  },
  pendingPlate: {
    backgroundColor: colors.raisedSurface,
  },
});
