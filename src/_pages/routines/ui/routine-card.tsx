import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, colors, fonts, fontSizes, radii, spacing } from '@/shared/ui';

import type { Routine } from '../api/list-routines';

type RoutineCardProps = { routine: Routine; children?: ReactNode };

export function RoutineCard({ routine: { id, name }, children }: RoutineCardProps) {
  const router = useRouter();

  return (
    <View style={styles.card}>
      <View style={styles.heading}>
        <Text style={styles.name}>{name}</Text>
        <Button
          label="Editar"
          accessibilityLabel={`Editar ${name}`}
          variant="link"
          onPress={() => router.push({ pathname: '/routines/[id]', params: { id } })}
        />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.medium,
    marginBottom: spacing.medium,
    padding: spacing.large,
    borderRadius: radii.large,
    backgroundColor: colors.surface,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.small,
  },
  name: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.heading,
    fontWeight: '700',
  },
});
