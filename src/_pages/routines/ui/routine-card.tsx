import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button, colors, fonts, fontSizes, radii, spacing } from '@/shared/ui';

import type { Routine } from '../api/list-routines';

export function RoutineCard({ routine: { id, name } }: { routine: Routine }) {
  const router = useRouter();

  return (
    <View style={styles.card}>
      <Text style={styles.name}>{name}</Text>
      <Button
        label="Editar"
        accessibilityLabel={`Editar ${name}`}
        variant="link"
        onPress={() => router.push({ pathname: '/routines/[id]', params: { id } })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.small,
    marginBottom: spacing.medium,
    padding: spacing.large,
    borderRadius: radii.large,
    backgroundColor: colors.surface,
  },
  name: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.heading,
    fontWeight: '700',
  },
});
