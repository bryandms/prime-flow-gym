import Constants from 'expo-constants';
import { openURL } from 'expo-linking';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ErrorMessage, colors, fonts, fontSizes, opacities } from '@/shared/ui';

const CHANGELOG_URL = 'https://github.com/bryandms/prime-flow-gym/blob/main/CHANGELOG.md';

/** Opens what changed in this version, on GitHub. */
export function AppVersion() {
  const version = Constants.expoConfig?.version ?? '';
  const label = `Versión ${version}`;
  const [hasFailed, setHasFailed] = useState(false);

  async function openChanges() {
    setHasFailed(false);
    await openURL(`${CHANGELOG_URL}#${headingAnchor(version)}`).catch(() => setHasFailed(true));
  }

  return (
    <View>
      {hasFailed && (
        <ErrorMessage
          message="No se pudieron abrir los cambios. Inténtalo de nuevo."
          style={styles.error}
        />
      )}
      <Pressable
        accessibilityLabel={label}
        accessibilityRole="link"
        onPress={openChanges}
        style={({ pressed }) => [styles.link, pressed && styles.pressed]}
      >
        <Text style={styles.label}>{label}</Text>
      </Pressable>
    </View>
  );
}

/** GitHub removes the punctuation of a heading to make its link. */
function headingAnchor(heading: string) {
  return heading.replaceAll('.', '');
}

const styles = StyleSheet.create({
  error: {
    textAlign: 'center',
  },
  link: {
    alignSelf: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  label: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    textDecorationLine: 'underline',
  },
  pressed: {
    opacity: opacities.pressed,
  },
});
