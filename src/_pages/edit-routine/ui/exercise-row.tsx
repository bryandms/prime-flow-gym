import { Lucide } from '@react-native-vector-icons/lucide';
import { useEffect } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  useAnimatedValue,
  View,
  type LayoutRectangle,
} from 'react-native';

import { colors, fonts, fontSizes, opacities, radii, spacing } from '@/shared/ui';

import type { RoutineExercise } from '../api/list-exercises';
import { DragHandle } from './drag-handle';

const SHIFT_TIME = 150;

type ExerciseRowProps = {
  exercise: RoutineExercise;
  /** While one of the rows is dragged: how this one moves, or null if none is. */
  movement: { shift: number; dragOffset: Animated.Value | null } | null;
  onPress: () => void;
  onMeasure: (layout: LayoutRectangle) => void;
  onMove: (id: string, distance: number) => void;
  onDrop: (id: string, distance: number) => void;
};

export function ExerciseRow({
  exercise: { id, name, setCount },
  movement,
  onPress,
  onMeasure,
  onMove,
  onDrop,
}: ExerciseRowProps) {
  const setCountLabel = setCount === 1 ? '1 serie' : `${setCount} series`;
  const shiftOffset = useShiftOffset(movement?.shift ?? 0);
  const isDragged = Boolean(movement?.dragOffset);

  return (
    <Animated.View
      onLayout={({ nativeEvent }) => onMeasure(nativeEvent.layout)}
      // Without a drag there is no offset, so the new order and the end of the drag are drawn at once.
      style={[
        styles.row,
        movement && { transform: [{ translateY: movement.dragOffset ?? shiftOffset }] },
        isDragged && styles.dragged,
      ]}
    >
      <DragHandle id={id} label={`Mover ${name}`} onMove={onMove} onDrop={onDrop} />
      <Pressable
        accessibilityLabel={`${name}, ${setCountLabel}`}
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.exercise, pressed && styles.pressed]}
      >
        <View style={styles.description}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.setCount}>{setCountLabel}</Text>
        </View>
        <Lucide color={colors.mutedText} name="chevron-right" size={20} />
      </Pressable>
    </Animated.View>
  );
}

function useShiftOffset(shift: number) {
  const shiftOffset = useAnimatedValue(0);

  useEffect(() => {
    const animation = Animated.timing(shiftOffset, {
      toValue: shift,
      duration: SHIFT_TIME,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [shift, shiftOffset]);

  return shiftOffset;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.raisedSurface,
  },
  dragged: {
    zIndex: 1,
    borderRadius: radii.small,
    backgroundColor: colors.raisedSurface,
  },
  exercise: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    minHeight: 64,
    paddingVertical: spacing.small,
  },
  description: {
    flex: 1,
  },
  name: {
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
  setCount: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.small,
  },
  pressed: {
    opacity: opacities.pressed,
  },
});
