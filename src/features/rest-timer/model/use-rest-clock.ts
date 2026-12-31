import type { Rest } from '@/entities/workout';
import { formatTime, useClockValue } from '@/shared/date';

/** What the rest shows at each moment. It stays at zero until the user continues. */
export function useRestClock({ endsAt }: Rest) {
  const secondsLeft = useClockValue(() =>
    Math.max(0, Math.ceil((Date.parse(endsAt) - Date.now()) / 1_000)),
  );
  const hasEnded = secondsLeft === 0;

  return {
    label: hasEnded ? 'Descanso terminado' : 'Descanso',
    time: formatTime(secondsLeft),
    skipLabel: hasEnded ? 'Continuar' : 'Saltar descanso',
  };
}
