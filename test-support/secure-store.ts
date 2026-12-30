/**
 * Replaces expo-secure-store, whose native module does not exist in Jest, with memory.
 * Only what the app uses is covered.
 */
const storedValues = new Map<string, string>();
let isUnreadable = false;

export function getItem(key: string) {
  if (isUnreadable) throw new Error('Could not decrypt the value');
  return storedValues.get(key) ?? null;
}

export function setItem(key: string, value: string) {
  storedValues.set(key, value);
  isUnreadable = false;
}

export async function deleteItemAsync(key: string) {
  storedValues.delete(key);
}

export function startSignedOut() {
  storedValues.clear();
  isUnreadable = false;
}

export function startSignedIn() {
  const session = {
    access_token: 'access-token',
    refresh_token: 'refresh-token',
    expires_at: Date.UTC(2100, 0, 1) / 1_000,
    user: { id: 'f3b0c1de-0000-4000-8000-000000000001' },
  };
  storedValues.set('session', JSON.stringify(session));
}

/** Makes reading fail, like a damaged encryption key would, until a value is saved again. */
export function damageStoredValues() {
  isUnreadable = true;
}
