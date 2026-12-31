import type { ReactNode } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, fontSizes, radii, spacing } from './theme';

type BottomPanelProps = {
  title: string;
  children: ReactNode;
  /** Runs when the user goes back. */
  onClose: () => void;
};

/** Asks at the bottom of the screen, over it. */
export function BottomPanel({ title, children, onClose }: BottomPanelProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      animationType="fade"
      navigationBarTranslucent
      onRequestClose={onClose}
      statusBarTranslucent
      transparent
    >
      <View style={styles.backdrop}>
        <View
          accessibilityViewIsModal
          style={[styles.panel, { paddingBottom: spacing.extraLarge + insets.bottom }]}
        >
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: colors.backdrop,
  },
  panel: {
    gap: spacing.large,
    paddingHorizontal: spacing.extraLarge,
    paddingTop: spacing.huge,
    borderTopLeftRadius: radii.extraLarge,
    borderTopRightRadius: radii.extraLarge,
    backgroundColor: colors.surface,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.panelTitle,
    fontWeight: '700',
  },
});
