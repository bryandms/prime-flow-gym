import { useSyncExternalStore } from 'react';

import { hasStoredSession, subscribeToSession } from './stored-session';

export function useIsSignedIn() {
  return useSyncExternalStore(subscribeToSession, hasStoredSession);
}
