import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { Button, ConfirmationPanel } from '@/shared/ui';

import { discardWorkout } from '../api/discard-workout';

export function DiscardWorkout({ workoutId }: { workoutId: string }) {
  const router = useRouter();
  const database = useSQLiteContext();
  const [isConfirming, setIsConfirming] = useState(false);
  const [isDiscarding, setIsDiscarding] = useState(false);

  async function discardAndReturn() {
    setIsDiscarding(true);
    await discardWorkout(database, workoutId);
    router.dismissTo('/');
  }

  return (
    <>
      <Button
        label="Descartar entrenamiento"
        variant="plain"
        onPress={() => setIsConfirming(true)}
      />
      {isConfirming && (
        <ConfirmationPanel
          title="¿Descartar este entrenamiento?"
          message="Se borrará lo que registraste. No podrás recuperarlo."
          confirmLabel="Descartar entrenamiento"
          cancelLabel="Seguir entrenando"
          isRunning={isDiscarding}
          onConfirm={discardAndReturn}
          onCancel={() => setIsConfirming(false)}
        />
      )}
    </>
  );
}
