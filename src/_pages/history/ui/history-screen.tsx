import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { WorkoutList } from './workout-list';

export function HistoryScreen() {
  return (
    <SafeAreaView edges={['top', 'right', 'left']} style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        Historial
      </Text>
      <WorkoutList />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: spacing.extraLarge,
    paddingTop: spacing.extraLarge,
    backgroundColor: colors.background,
  },
  title: {
    marginBottom: spacing.medium,
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
});
