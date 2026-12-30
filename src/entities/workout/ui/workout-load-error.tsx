import { LoadError } from '@/shared/ui';

export function WorkoutLoadError({ onRetry }: { onRetry: () => void }) {
  return <LoadError message="No se pudo cargar el entrenamiento." onRetry={onRetry} />;
}
