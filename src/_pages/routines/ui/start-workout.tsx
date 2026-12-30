import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/shared/ui';

import type { Routine } from '../api/list-routines';
import { startWorkout } from '../api/start-workout';

export function StartWorkout({ routine: { id, name } }: { routine: Routine }) {
  const router = useRouter();
  const database = useSQLiteContext();

  async function startAndOpen() {
    const workoutId = await startWorkout(database, id);
    router.push({ pathname: '/workouts/[id]', params: { id: workoutId } });
  }

  return (
    <View style={styles.row}>
      <Button
        label="Iniciar"
        accessibilityLabel={`Iniciar ${name}`}
        variant="compactPrimary"
        onPress={startAndOpen}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
});
