import { MAX_REST, MIN_REST } from './sets-schema';

const FIRST_REST = 90;
const REST_STEP = 15;

export function increaseRest(seconds: number | null) {
  return seconds === null ? FIRST_REST : Math.min(seconds + REST_STEP, MAX_REST);
}

/** Below the shortest rest there is none. */
export function decreaseRest(seconds: number | null) {
  return seconds === null || seconds <= MIN_REST ? null : seconds - REST_STEP;
}
