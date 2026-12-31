const FIRST_REST = 90;
const REST_STEP = 15;

export function increaseRest(seconds: number | null) {
  return seconds === null ? FIRST_REST : seconds + REST_STEP;
}

export function decreaseRest(seconds: number | null) {
  return seconds === null ? null : seconds - REST_STEP;
}
