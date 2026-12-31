import { Lucide } from '@react-native-vector-icons/lucide';
import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { StyleSheet, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, fontSizes } from '@/shared/ui';

const BAR_HEIGHT = 76;

export function TabsLayout() {
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: styles.screen,
        tabBarActiveTintColor: colors.lightAccent,
        tabBarInactiveTintColor: colors.mutedText,
        tabBarItemStyle: styles.tab,
        tabBarLabelPosition: 'below-icon',
        tabBarLabelStyle: styles.label,
        tabBarStyle: [styles.bar, { height: BAR_HEIGHT + insets.bottom }],
      }}
    >
      <Tabs.Screen name="index" options={describeTab('Entrenar', 'dumbbell')} />
      <Tabs.Screen name="history" options={describeTab('Historial', 'clock')} />
    </Tabs>
  );
}

function describeTab(title: string, icon: ComponentProps<typeof Lucide>['name']) {
  return {
    title,
    // Without it, iOS adds the position of the tab in English.
    tabBarAccessibilityLabel: title,
    tabBarIcon: ({ color }: { color: ColorValue }) => (
      <Lucide color={color} name={icon} size={24} />
    ),
  };
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.background,
  },
  bar: {
    borderTopWidth: 0,
    backgroundColor: colors.surface,
  },
  tab: {
    justifyContent: 'center',
  },
  label: {
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    fontWeight: '700',
  },
});
