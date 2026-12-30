import { deleteItemAsync, getItem, setItem } from 'expo-secure-store';

export const SESSION_KEY = 'session';

const sessionListeners = new Set<() => void>();

export const sessionStorage = {
  getItem: readItem,
  setItem(key: string, value: string) {
    setItem(key, value);
    notifyListeners();
  },
  async removeItem(key: string) {
    await deleteItemAsync(key);
    notifyListeners();
  },
};

export function hasStoredSession() {
  return readItem(SESSION_KEY) !== null;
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
