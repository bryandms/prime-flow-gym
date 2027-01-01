import { Lucide } from '@react-native-vector-icons/lucide';
import { useMemo } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/shared/ui';

import type { RoutineExercise } from '../api/list-exercises';

type DragHandleProps = {
  exercise: RoutineExercise;
  isFirst: boolean;
  isLast: boolean;
  isDisabled: boolean;
  /** They cannot change during a drag, or it would forget where it started. */
  onGrab: (id: string) => void;
  onMove: (id: string, distance: number) => void;
  onDrop: (id: string, distance: number) => void;
  onCancel: () => void;
  /** For TalkBack, which cannot drag: one place up or down. */
  onStep: (step: -1 | 1) => void;
};

const MOVE_UP = { name: 'moveUp', label: 'Subir' };
const MOVE_DOWN = { name: 'moveDown', label: 'Bajar' };

export function DragHandle({
  exercise: { id, name },
  isFirst,
  isLast,
  isDisabled,
  onGrab,
  onMove,
  onDrop,
  onCancel,
  onStep,
}: DragHandleProps) {
  const { panHandlers } = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !isDisabled,
        onPanResponderGrant: () => onGrab(id),
        onPanResponderMove: (_event, { dy }) => onMove(id, dy),
        onPanResponderRelease: (_event, { dy }) => onDrop(id, dy),
        // Only the system can stop a drag, for example to show a call.
        onPanResponderTerminationRequest: () => false,
        onPanResponderTerminate: onCancel,
      }),
    [id, isDisabled, onGrab, onMove, onDrop, onCancel],
  );

  return (
    <View
      accessible
      accessibilityLabel={`Mover ${name}`}
      accessibilityActions={[...(isFirst ? [] : [MOVE_UP]), ...(isLast ? [] : [MOVE_DOWN])]}
      onAccessibilityAction={({ nativeEvent }) => {
        if (!isDisabled) onStep(nativeEvent.actionName === MOVE_UP.name ? -1 : 1);
      }}
      style={styles.handle}
      {...panHandlers}
    >
      <Lucide color={colors.mutedText} name="equal" size={20} />
    </View>
  );
}

const styles = StyleSheet.create({
  handle: {
    justifyContent: 'center',
    alignSelf: 'stretch',
    width: 48,
    // The name starts closer than the area to touch ends, so this one goes over it.
    marginRight: -spacing.medium,
    zIndex: 1,
  },
});
