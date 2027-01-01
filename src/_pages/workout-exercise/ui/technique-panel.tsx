import { ScrollView, StyleSheet, Text, View } from 'react-native';

import type { WorkoutExercise } from '@/entities/workout';
import { BottomPanel, Button, colors, fonts, fontSizes, spacing } from '@/shared/ui';

type TechniquePanelProps = { exercise: WorkoutExercise; onClose: () => void };

export function TechniquePanel({
  exercise: { instructions, notes },
  onClose,
}: TechniquePanelProps) {
  return (
    <BottomPanel title="Técnica" onClose={onClose}>
      <ScrollView contentContainerStyle={styles.sections} style={styles.scroll}>
        {instructions !== null && <Section title="Instrucciones" text={instructions} />}
        {notes !== null && <Section title="Notas" text={notes} />}
      </ScrollView>
      <Button label="Cerrar" onPress={onClose} />
    </BottomPanel>
  );
}

function Section({ title, text }: { title: string; text: string }) {
  return (
    <View style={styles.section}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
  },
  sections: {
    gap: spacing.large,
  },
  section: {
    gap: spacing.extraSmall,
  },
  title: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
    fontWeight: '700',
  },
  text: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
});
