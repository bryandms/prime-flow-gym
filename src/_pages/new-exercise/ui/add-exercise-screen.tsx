import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DeletedRoutineMessage } from '@/entities/routine';
import { Button, ScreenHeader, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { useRoutine } from '../model/use-routine';
import { SavedExercises } from './saved-exercises';
import { SearchField } from './search-field';

export function AddExerciseScreen() {
  const { id: routineId } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { routineName, isRoutineDeleted } = useRoutine(routineId);
  const [searchText, setSearchText] = useState('');

  return (
    <SafeAreaView style={styles.screen}>
      <ScreenHeader title={routineName} onBack={() => router.back()} />
      {isRoutineDeleted ? (
        <DeletedRoutineMessage />
      ) : (
        <KeyboardAvoidingView behavior="padding" style={styles.content}>
          <Text accessibilityRole="header" style={styles.title}>
            Agregar ejercicio
          </Text>
          <SearchField label="Buscar ejercicio" value={searchText} onChangeText={setSearchText} />
          <Button
            label="Crear ejercicio nuevo"
            icon="plus"
            variant="secondary"
            onPress={() =>
              router.push({
                pathname: '/routines/[id]/exercises/new',
                params: { id: routineId },
              })
            }
          />
          <View style={styles.list}>
            <SavedExercises routineId={routineId} searchText={searchText} />
          </View>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: spacing.extraLarge,
    paddingTop: spacing.small,
    paddingBottom: spacing.extraLarge,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
    gap: spacing.medium,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
  list: {
    flex: 1,
  },
});
