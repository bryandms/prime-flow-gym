import { SESSION_KEY, sessionStorage } from './stored-session';
import { createSupabaseClient, discardSupabaseClient } from './supabase-client';

/** Ends only the session of this device. It does not wait for Supabase, so it works offline. */
export async function endSession() {
  const session = sessionStorage.getItem(SESSION_KEY);
  discardSupabaseClient();
  await sessionStorage.removeItem(SESSION_KEY);
  if (session) revokeSession(session).catch(() => {});
}

/** Uses a copy of the session, because an expired one is renewed first and would be saved again. */
function revokeSession(session: string) {
  const client = createSupabaseClient(createMemoryStorage(session));
  // By default, Supabase ends the sessions of every device.
  return client.auth.signOut({ scope: 'local' });
}

function createMemoryStorage(session: string) {
  const values = new Map([[SESSION_KEY, session]]);
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem(key: string, value: string) {
      values.set(key, value);
    },
    removeItem(key: string) {
      values.delete(key);
    },
  };
}
