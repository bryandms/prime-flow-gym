import { useRef } from 'react';

/** Longer than the time between the two taps of a double tap. */
const PAUSE_TIME = 500;

/**
 * For a screen where a press changes what is under the finger, so a second tap would press
 * something else.
 */
export function usePressPause() {
  const pauseStart = useRef(-Infinity);

  function pausePresses() {
    pauseStart.current = performance.now();
  }

  function pressUnlessPaused(action: () => void) {
    if (performance.now() - pauseStart.current >= PAUSE_TIME) action();
  }

  return { pausePresses, pressUnlessPaused };
}
