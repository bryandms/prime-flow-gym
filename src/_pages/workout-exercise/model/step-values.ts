import {
  MAX_DURATION,
  MAX_REPS,
  MAX_WEIGHT,
  MIN_DURATION,
  formatDuration,
  parseDuration,
} from '@/entities/exercise';
import { formatWeight } from '@/shared/weight';

/** Going down to zero leaves the field empty, which means no weight. */
export function stepWeight(text: string, change: number) {
  const weight = parseNumber(text) + change;
  if (Number.isNaN(weight)) return text;
  if (weight <= 0) return '';
  // Two decimals, because 20.1 + 2.5 is not exact in floating point.
  return formatWeight(Math.min(Math.round(weight * 100) / 100, MAX_WEIGHT));
}

export function stepReps(text: string, change: number) {
  const reps = parseNumber(text) + change;
  if (Number.isNaN(reps)) return text;
  return String(Math.min(Math.max(reps, 1), MAX_REPS));
}

/** The change is in seconds. */
export function stepDuration(text: string, change: number) {
  const seconds = parseDuration(text) + change;
  return formatDuration(Math.min(Math.max(seconds, MIN_DURATION), MAX_DURATION));
}

/** An empty field counts as zero. */
function parseNumber(text: string) {
  return Number(text.replace(',', '.'));
}
