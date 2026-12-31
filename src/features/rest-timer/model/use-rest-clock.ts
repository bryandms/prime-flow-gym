import type { Rest } from '@/entities/workout';
import { formatTime } from '@/shared/date';

import { useSecondsLeft } from './use-seconds-left';

/** What the rest shows at each moment. It stays at zero until the user continues. */
export function useRestClock({ endsAt }: Rest) {
  const secondsLeft = useSecondsLeft(endsAt);
  const hasEnded = secondsLeft === 0;

  return {
    label: hasEnded ? 'Descanso terminado' : 'Descanso',
    time: formatTime(secondsLeft),
    skipLabel: hasEnded ? 'Continuar' : 'Saltar descanso',
  };
}
