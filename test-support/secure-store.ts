/**
 * Replaces expo-secure-store, whose native module does not exist in Jest, with memory.
 * Only what the app uses is covered.
 */
const storedValues = new Map<string, string>();

export function getItem(key: string) {
  return storedValues.get(key) ?? null;
}

export function setItem(key: string, value: string) {
  storedValues.set(key, value);
}

export async function deleteItemAsync(key: string) {
  storedValues.delete(key);
}

export function startSignedOut() {
  storedValues.clear();
}

export function startSignedIn() {
  storedValues.set('session', '{}');
}
