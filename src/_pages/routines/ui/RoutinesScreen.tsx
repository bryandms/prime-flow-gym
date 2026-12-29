import { FlashList } from '@shopify/flash-list';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { listRoutines, type Routine } from '../api/listRoutines';

export function RoutinesScreen() {
  const database = useSQLiteContext();
  const [routines, setRoutines] = useState<Routine[]>();

  useFocusEffect(
    useCallback(() => {
      listRoutines(database).then(setRoutines);
    }, [database]),
  );

  return (
    <SafeAreaView style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        Tus rutinas
      </Text>
      {routines?.length === 0 && <EmptyState />}
      {routines && routines.length > 0 && (
        <FlashList
          data={routines}
          keyExtractor={(routine) => routine.id}
          renderItem={({ item }) => <RoutineCard name={item.name} />}
        />
      )}
    </SafeAreaView>
  );
}

function EmptyState() {
  const router = useRouter();

  return (
    <View style={styles.emptyState}>
      <Text style={styles.message}>Aún no tienes rutinas.</Text>
      <Button label="Crear rutina" onPress={() => router.push('/routines/new')} />
    </View>
  );
}

function RoutineCard({ name }: { name: string }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{name}</Text>
    </View>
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
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.extraLarge,
  },
  message: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    textAlign: 'center',
  },
  card: {
    marginBottom: spacing.medium,
    padding: spacing.large,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  cardTitle: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.heading,
    fontWeight: '700',
  },
});
