import { StyleSheet, Text } from 'react-native';

import {
  BottomPanel,
  Button,
  ConfirmationPanel,
  IconButton,
  colors,
  fonts,
  fontSizes,
} from '@/shared/ui';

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
  const { panel, isSigningOut, hasFailed, askForConfirmation, confirm, cancel } = useSignOut({
    onFailed,
  });

  return (
    <>
      <IconButton icon="log-out" label="Cerrar sesión" onPress={askForConfirmation} />
      {panel === 'workoutInProgress' && <WorkoutInProgressPanel onClose={cancel} />}
      {panel && panel !== 'workoutInProgress' && (
        <ConfirmationPanel
          {...QUESTIONS[panel]}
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

function WorkoutInProgressPanel({ onClose }: { onClose: () => void }) {
  return (
    <BottomPanel title="Tienes un entrenamiento en curso" onClose={onClose}>
      <Text style={styles.message}>Finalízalo o descártalo antes de cerrar sesión.</Text>
      <Button label="Entendido" onPress={onClose} />
    </BottomPanel>
  );
}

const styles = StyleSheet.create({
  message: {
    color: colors.mutedText,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
});
