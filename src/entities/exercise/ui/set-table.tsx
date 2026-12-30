import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, fontSizes, spacing } from '@/shared/ui';

type SetTableHeaderProps = { weightLabel: string; hasActions?: boolean };

export function SetTableHeader({ weightLabel, hasActions = false }: SetTableHeaderProps) {
  return (
    <View style={[styles.row, styles.header]}>
      <View style={styles.position} />
      <Text style={[styles.value, styles.columnLabel]}>Repeticiones</Text>
      <Text style={[styles.value, styles.columnLabel]}>{weightLabel}</Text>
      {hasActions && <View style={styles.action} />}
    </View>
  );
}

type SetRowProps = {
  position: number;
  reps: ReactNode;
  weight: ReactNode;
  action?: ReactNode;
  testID?: string;
};

export function SetRow({ position, reps, weight, action, testID }: SetRowProps) {
  return (
    <View style={styles.row} testID={testID}>
      <Text style={[styles.position, styles.positionLabel]}>{position}</Text>
      <View style={styles.value}>{reps}</View>
      <View style={styles.value}>{weight}</View>
      {action && <View style={styles.action}>{action}</View>}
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
  action: {
    alignItems: 'center',
    width: 48,
  },
  columnLabel: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    textAlign: 'center',
  },
});
