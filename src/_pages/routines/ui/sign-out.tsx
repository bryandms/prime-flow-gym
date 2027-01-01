import { ConfirmationPanel, IconButton } from '@/shared/ui';

import { useSignOut } from '../model/use-sign-out';

const QUESTIONS = {
  confirmation: {
    title: '¿Cerrar sesión?',
    message: 'Tus datos se borrarán de este teléfono. Los recuperarás al volver a entrar.',
    confirmLabel: 'Cerrar sesión',
  },
  pendingChanges: {
    title: 'Hay cambios sin sincronizar',
    message: 'No se pudieron subir a tu cuenta. Si cierras sesión ahora, los perderás.',
    confirmLabel: 'Cerrar sesión y perder cambios',
  },
};

export function SignOut({ onFailed }: { onFailed: () => void }) {
  const { question, isSigningOut, hasFailed, askForConfirmation, confirm, cancel } = useSignOut({
    onFailed,
  });

  return (
    <>
      <IconButton icon="log-out" label="Cerrar sesión" onPress={askForConfirmation} />
      {question && (
        <ConfirmationPanel
          {...QUESTIONS[question]}
          cancelLabel="Cancelar"
          isRunning={isSigningOut}
          errorMessage={hasFailed ? 'No se pudo cerrar la sesión. Inténtalo de nuevo.' : undefined}
          onConfirm={confirm}
          onCancel={cancel}
        />
      )}
    </>
  );
}
