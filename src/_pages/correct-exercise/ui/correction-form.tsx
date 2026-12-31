import { useSQLiteContext } from 'expo-sqlite';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SetFields, SetTableHeader, useSetsForm, type SetsValues } from '@/entities/exercise';
import type { WorkoutExercise } from '@/entities/workout';
import { Button, colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { saveCorrections } from '../api/save-corrections';
import { toSetsInput } from '../model/to-sets-input';

type CorrectionFormProps = { exercise: WorkoutExercise; onSaved: () => void };

export function CorrectionForm({ exercise, onSaved }: CorrectionFormProps) {
  const database = useSQLiteContext();
  const { control, handleSubmit } = useSetsForm(toSetsInput(exercise));

  async function saveAndLeave(corrected: SetsValues) {
    await saveCorrections(database, { loaded: exercise, corrected });
    onSaved();
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.keyboardArea}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
      >
        <View>
          <Text accessibilityRole="header" style={styles.title}>
            {exercise.name}
          </Text>
          <Text style={styles.hint}>Deja vacías las series que no hiciste.</Text>
        </View>
        <SetTableHeader hasActions={false} />
        {exercise.sets.map((set, index) => (
          <SetFields key={set.id} control={control} index={index} showsUnit />
        ))}
      </ScrollView>
      <Button label="Listo" onPress={handleSubmit(saveAndLeave)} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  keyboardArea: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  content: {
    gap: spacing.medium,
    paddingBottom: spacing.medium,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
  hint: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
});
