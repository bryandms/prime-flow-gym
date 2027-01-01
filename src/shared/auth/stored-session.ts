import { deleteItemAsync, getItem, setItem } from 'expo-secure-store';

export const SESSION_KEY = 'session';

const sessionListeners = new Set<() => void>();

let deletionCount = 0;

/**
 * Each client has its own. After the session is deleted, the older ones change nothing: a renewal that
 * ends late would save the session again.
 */
export function createSessionStorage() {
  const initialDeletionCount = deletionCount;
  return {
    getItem: readItem,
    setItem(key: string, value: string) {
      if (deletionCount !== initialDeletionCount) return;
      setItem(key, value);
      notifyListeners();
    },
    async removeItem(key: string) {
      if (deletionCount !== initialDeletionCount) return;
      await deleteItemAsync(key);
      notifyListeners();
    },
  };
}

export function readStoredSession() {
  return readItem(SESSION_KEY);
}

export function hasStoredSession() {
  return readStoredSession() !== null;
}

export async function deleteStoredSession() {
  deletionCount++;
  await deleteItemAsync(SESSION_KEY);
  notifyListeners();
}

export function subscribeToSession(listener: () => void) {
  sessionListeners.add(listener);
  return () => {
    sessionListeners.delete(listener);
  };
}

function notifyListeners() {
  sessionListeners.forEach((notify) => notify());
}

// A damaged encryption key makes reading fail. Signing in again replaces the session.
function readItem(key: string) {
  try {
    return getItem(key);
  } catch {
    return null;
  }
}
