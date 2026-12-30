import { StyleSheet, Text, View } from 'react-native';

import { IconButton } from './icon-button';
import { colors, fonts, fontSizes, spacing } from './theme';

type ScreenHeaderProps = { title: string; onBack: () => void };

export function ScreenHeader({ title, onBack }: ScreenHeaderProps) {
  return (
    <View style={styles.header}>
      <IconButton icon="chevron-left" label="Volver" onPress={onBack} />
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.tiny,
    minHeight: 52,
    marginLeft: -12,
    marginBottom: spacing.medium,
  },
  title: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
});
