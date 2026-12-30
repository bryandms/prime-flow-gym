import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useSetsForm } from '@/entities/exercise';
import type { WorkoutExercise } from '@/entities/workout';
import { colors, fonts, fontSizes, spacing } from '@/shared/ui';

import { toSetsInput } from '../model/to-sets-input';
import { SetFields } from './set-fields';
import { SetRow } from './set-row';

export function SetLog({ exercise: { name, sets } }: { exercise: WorkoutExercise }) {
  const form = useSetsForm(toSetsInput(sets));
  const [currentIndex, setCurrentIndex] = useState(0);

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.keyboardArea}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
      >
        <Text accessibilityRole="header" style={styles.title}>
          {name}
        </Text>
        <View>
          {sets.map((set, index) => (
            <SetRow
              key={set.id}
              position={index + 1}
              set={set}
              isCurrent={index === currentIndex}
              onPress={() => setCurrentIndex(index)}
            />
          ))}
        </View>
      </ScrollView>
      <SetFields key={currentIndex} control={form.control} index={currentIndex} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  keyboardArea: {
    flex: 1,
    gap: spacing.medium,
  },
  scroll: {
    flex: 1,
  },
  content: {
    gap: spacing.medium,
  },
  title: {
    color: colors.text,
    fontFamily: fonts.heading,
    fontSize: fontSizes.title,
    fontWeight: '700',
  },
});
