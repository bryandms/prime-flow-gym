import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';

import { ConfirmationPanel, IconButton } from '@/shared/ui';

import { signOut } from '../api/sign-out';

export function SignOut() {
  const database = useSQLiteContext();
  const [isConfirming, setIsConfirming] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  async function deleteAndSignOut() {
    setIsSigningOut(true);
    await signOut(database);
  }

  return (
    <>
      <IconButton icon="log-out" label="Cerrar sesión" onPress={() => setIsConfirming(true)} />
      {isConfirming && (
        <ConfirmationPanel
          title="¿Cerrar sesión?"
          message="Tus datos se borrarán de este teléfono. Los recuperarás al volver a entrar."
          confirmLabel="Cerrar sesión"
          cancelLabel="Cancelar"
          isRunning={isSigningOut}
          onConfirm={deleteAndSignOut}
          onCancel={() => setIsConfirming(false)}
        />
      )}
    </>
  );
}
