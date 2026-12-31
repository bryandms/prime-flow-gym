/**
 * Replaces expo-secure-store, whose native module does not exist in Jest, with memory.
 * Only what the app uses is covered.
 */
import { randomUUID } from 'node:crypto';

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

const EXPIRED = Date.UTC(2026, 0, 1) / 1_000;
const NOT_EXPIRED = Date.UTC(2100, 0, 1) / 1_000;

export function startSignedIn() {
  storeSession({ access_token: 'access-token', expires_at: NOT_EXPIRED });
}

export function startWithExpiredSession() {
  storeSession({ access_token: 'expired-access-token', expires_at: EXPIRED });
}

/**
 * The session is expired and the server refuses to renew it. Its token is always new, because the
 * library remembers for a minute the ones that were refused, also between tests.
 */
export function startWithRejectedSession() {
  storeSession({
    access_token: 'expired-access-token',
    refresh_token: `rejected-${randomUUID()}`,
    expires_at: EXPIRED,
  });
}

type StoredSession = { access_token: string; refresh_token?: string; expires_at: number };

function storeSession(session: StoredSession) {
  const user = { id: 'f3b0c1de-0000-4000-8000-000000000001' };
  storedValues.clear();
  storedValues.set('session', JSON.stringify({ refresh_token: 'refresh-token', user, ...session }));
}

/** Makes reading fail, like a damaged encryption key would, until a value is saved again. */
export function damageStoredValues() {
  isUnreadable = true;
}
