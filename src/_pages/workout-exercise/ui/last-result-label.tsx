import { StyleSheet, Text } from 'react-native';

import { colors, fonts, fontSizes } from '@/shared/ui';

import type { LastResult } from '../api/list-last-results';
import { describeValues } from '../model/describe-values';

export function LastResultLabel({ result }: { result: LastResult }) {
  return (
    <Text style={styles.label}>
      Última vez: <Text style={styles.values}>{describeValues(result)}</Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  label: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
  values: {
    color: colors.text,
    fontWeight: '700',
  },
});
