import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { ConfirmationPanel, IconButton } from '@/shared/ui';

import { signOut } from '../api/sign-out';

type SignOutProps = {
  /** Loads the screen again, because the data can be deleted even if the session could not end. */
  onFailed: () => void;
};

export function SignOut({ onFailed }: SignOutProps) {
  const database = useSQLiteContext();
  const [isConfirming, setIsConfirming] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  function askForConfirmation() {
    setHasFailed(false);
    setIsConfirming(true);
  }

  async function deleteAndSignOut() {
    setIsSigningOut(true);
    setHasFailed(false);
    try {
      await signOut(database);
    } catch {
      setIsSigningOut(false);
      setHasFailed(true);
      onFailed();
    }
  }

  return (
    <>
      <IconButton icon="log-out" label="Cerrar sesión" onPress={askForConfirmation} />
      {isConfirming && (
        <ConfirmationPanel
          title="¿Cerrar sesión?"
          message="Tus datos se borrarán de este teléfono. Los recuperarás al volver a entrar."
          confirmLabel="Cerrar sesión"
          cancelLabel="Cancelar"
          isRunning={isSigningOut}
          errorMessage={hasFailed ? 'No se pudo cerrar la sesión. Inténtalo de nuevo.' : undefined}
          onConfirm={deleteAndSignOut}
          onCancel={() => setIsConfirming(false)}
        />
      )}
    </>
  );
}
