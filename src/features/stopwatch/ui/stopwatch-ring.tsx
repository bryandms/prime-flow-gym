import { StyleSheet, View } from 'react-native';

import { colors } from '@/shared/ui';

export const DIAL_SIZE = 260;
const RING_WIDTH = 17;

/** An arc for the time left, from the top and clockwise, from 0 to 1. */
export function StopwatchRing({ partLeft }: { partLeft: number }) {
  const degrees = Math.min(partLeft, 1) * 360;

  return (
    <View aria-hidden style={styles.ring}>
      <View style={[styles.half, styles.rightHalf]}>
        <HalfCircle endDegrees={Math.min(degrees, 180)} style={styles.circleOnTheRight} />
      </View>
      <View style={styles.half}>
        <HalfCircle endDegrees={Math.max(degrees, 180)} />
      </View>
    </View>
  );
}

type HalfCircleProps = { endDegrees: number; style?: { left: number } };

/** Half a circle that ends there. What falls outside its half of the ring is not seen. */
function HalfCircle({ endDegrees, style }: HalfCircleProps) {
  // Its two sides are centred at 45°, so without turning it goes from -45° to 135°.
  return (
    <View style={[styles.circle, style, { transform: [{ rotate: `${endDegrees - 135}deg` }] }]} />
  );
}

const styles = StyleSheet.create({
  ring: {
    ...StyleSheet.absoluteFill,
    borderWidth: RING_WIDTH,
    borderColor: colors.raisedSurface,
    borderRadius: DIAL_SIZE / 2,
  },
  half: {
    position: 'absolute',
    // Over the border of the ring.
    top: -RING_WIDTH,
    left: -RING_WIDTH,
    width: DIAL_SIZE / 2,
    height: DIAL_SIZE,
    overflow: 'hidden',
  },
  rightHalf: {
    left: DIAL_SIZE / 2 - RING_WIDTH,
  },
  circle: {
    position: 'absolute',
    width: DIAL_SIZE,
    height: DIAL_SIZE,
    borderWidth: RING_WIDTH,
    borderTopColor: colors.accent,
    borderRightColor: colors.accent,
    borderBottomColor: 'transparent',
    borderLeftColor: 'transparent',
    borderRadius: DIAL_SIZE / 2,
  },
  circleOnTheRight: {
    left: -DIAL_SIZE / 2,
  },
});
