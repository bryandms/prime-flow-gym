import { isAuthError } from '@supabase/supabase-js';

const NO_RESPONSE_STATUS = 0;

export function signInErrorMessage(error: unknown) {
  if (isAuthError(error) && error.code === 'invalid_credentials') {
    return 'El correo o la contraseña no son correctos.';
  }
  if (isAuthError(error) && error.status === NO_RESPONSE_STATUS) {
    return 'No hay conexión. Revisa tu internet e inténtalo de nuevo.';
  }
  return 'No se pudo entrar. Inténtalo de nuevo.';
}
