import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, fontSizes, spacing } from '@/shared/ui';

export function SetTableHeader({ weightLabel }: { weightLabel: string }) {
  return (
    <View style={[styles.row, styles.header]}>
      <View style={styles.position} />
      <Text style={[styles.value, styles.columnLabel]}>Repeticiones</Text>
      <Text style={[styles.value, styles.columnLabel]}>{weightLabel}</Text>
    </View>
  );
}

type SetRowProps = { position: number; reps: ReactNode; weight: ReactNode; testID?: string };

export function SetRow({ position, reps, weight, testID }: SetRowProps) {
  return (
    <View style={styles.row} testID={testID}>
      <Text style={[styles.position, styles.positionLabel]}>{position}</Text>
      <View style={styles.value}>{reps}</View>
      <View style={styles.value}>{weight}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
  },
  header: {
    alignItems: 'flex-end',
  },
  // Two digits fit, also with a larger system font.
  position: {
    minWidth: 24,
  },
  positionLabel: {
    color: colors.mutedText,
    fontFamily: fonts.heading,
    fontSize: fontSizes.input,
    fontWeight: '700',
  },
  value: {
    flex: 1,
  },
  columnLabel: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    textAlign: 'center',
  },
});
