import { Lucide } from '@react-native-vector-icons/lucide';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { INCIDENT_REASONS, nameReason, type Incident } from '@/entities/workout';
import { capitalize } from '@/shared/text';
import { colors, fonts, fontSizes, opacities, spacing } from '@/shared/ui';

type ReasonOptionsProps = {
  /** Undefined until the user chooses one. */
  value: Incident['reason'] | undefined;
  onChange: (reason: Incident['reason']) => void;
};

export function ReasonOptions({ value, onChange }: ReasonOptionsProps) {
  return (
    <View accessibilityLabel="Motivo" accessibilityRole="radiogroup">
      {INCIDENT_REASONS.map((reason) => {
        const label = capitalize(nameReason(reason));
        const isChosen = reason === value;
        return (
          <Pressable
            key={reason}
            accessibilityLabel={label}
            accessibilityRole="radio"
            accessibilityState={{ checked: isChosen }}
            onPress={() => onChange(reason)}
            style={({ pressed }) => [styles.option, pressed && styles.pressed]}
          >
            <Lucide
              color={isChosen ? colors.accent : colors.mutedText}
              name={isChosen ? 'circle-dot' : 'circle'}
              size={24}
            />
            <Text style={styles.label}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    minHeight: 52,
  },
  label: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
  pressed: {
    opacity: opacities.pressed,
  },
});
