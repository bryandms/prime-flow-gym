import { FlashList } from '@shopify/flash-list';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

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
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/routines/new')}
        style={styles.createButton}
      >
        <Text style={styles.createButtonLabel}>Crear rutina</Text>
      </Pressable>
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
    paddingHorizontal: 20,
    paddingTop: 20,
    backgroundColor: '#17191c',
  },
  title: {
    marginBottom: 14,
    color: '#f5f5f2',
    fontFamily: 'Barlow Condensed',
    fontSize: 40,
    fontWeight: '700',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    gap: 20,
  },
  message: {
    color: '#b4b9c0',
    fontFamily: 'Barlow',
    fontSize: 17,
    textAlign: 'center',
  },
  createButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 64,
    borderRadius: 14,
    backgroundColor: '#ff7a1a',
  },
  createButtonLabel: {
    color: '#1c0d02',
    fontFamily: 'Barlow',
    fontSize: 20,
    fontWeight: '700',
  },
  card: {
    marginBottom: 14,
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#24272c',
  },
  cardTitle: {
    color: '#f5f5f2',
    fontFamily: 'Barlow Condensed',
    fontSize: 28,
    fontWeight: '700',
  },
});
