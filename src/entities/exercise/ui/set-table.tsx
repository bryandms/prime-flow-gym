import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { ExerciseType } from '@/shared/exercise-type';
import { colors, fonts, fontSizes, spacing } from '@/shared/ui';

const RESULT_LABELS: Record<Exclude<ExerciseType, 'cardio'>, string> = {
  reps: 'Repeticiones',
  time: 'Tiempo (min:s)',
};

type SetTableHeaderProps = {
  type: Exclude<ExerciseType, 'cardio'>;
  /** When each set has a switch and a button at the end. */
  hasActions?: boolean;
};

export function SetTableHeader({ type, hasActions = true }: SetTableHeaderProps) {
  // Next to the switch, a larger system font would break "Repeticiones" inside the word.
  const maxFontSizeMultiplier = hasActions ? 1 : undefined;

  return (
    <View style={[styles.row, styles.header]}>
      <View style={styles.position} />
      <Text
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        style={[styles.value, styles.columnLabel]}
      >
        {RESULT_LABELS[type]}
      </Text>
      <Text
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        style={[styles.value, styles.columnLabel]}
      >
        Peso (opcional)
      </Text>
      {hasActions && (
        <>
          <Text
            maxFontSizeMultiplier={maxFontSizeMultiplier}
            style={[styles.mark, styles.columnLabel]}
          >
            Al fallo
          </Text>
          <View style={styles.action} />
        </>
      )}
    </View>
  );
}

type SetRowProps = {
  position: number;
  /** The reps or the time. */
  result: ReactNode;
  weight: ReactNode;
  /** Whether it is to failure. */
  mark?: ReactNode;
  action?: ReactNode;
};

export function SetRow({ position, result, weight, mark, action }: SetRowProps) {
  return (
    <View style={styles.row}>
      <Text style={[styles.position, styles.positionLabel]}>{position}</Text>
      <View style={styles.value}>{result}</View>
      <View style={styles.value}>{weight}</View>
      {mark && <View style={styles.mark}>{mark}</View>}
      {action && <View style={styles.action}>{action}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  // On a phone 360 wide, the longest word of the labels fits in one line. Those with two words wrap.
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.extraSmall,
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
  mark: {
    alignItems: 'center',
    width: 52,
  },
  action: {
    alignItems: 'center',
    width: 44,
  },
  columnLabel: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    textAlign: 'center',
  },
});
