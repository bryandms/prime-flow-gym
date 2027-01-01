import { createClient, type SupabaseClient, type SupportedStorage } from '@supabase/supabase-js';

import { SESSION_KEY, createSessionStorage } from './stored-session';

// Both values are public: they ship in the app, and row level security protects the data.
const SUPABASE_URL = 'https://yubebsvjficojdnffxaa.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Tgbc9K0XG69tqQNkeHP7DA_4_2vCL88';

const REQUEST_TIME_LIMIT = 15_000;

const INVALID_SESSION_CODES = [
  'validation_failed',
  'refresh_token_not_found',
  'refresh_token_already_used',
  'session_not_found',
  'session_expired',
  'user_not_found',
  'user_banned',
];

let supabaseClient: SupabaseClient | undefined;

// Created on first use: a new client reads the saved session and, once expired, may delete it.
export function getSupabaseClient() {
  supabaseClient ??= createSupabaseClient(createSessionStorage());
  return supabaseClient;
}

/** Makes the next request start over with the saved session, without waiting for the current ones. */
export function discardSupabaseClient() {
  supabaseClient = undefined;
}

export function createSupabaseClient(storage: SupportedStorage) {
  const client: SupabaseClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      storage,
      storageKey: SESSION_KEY,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: { fetch: fetchAndReplaceClient },
  });
  return client;

  // After a failed renewal, a client repeats the failure for 60 seconds without contacting the
  // server. The next request uses a new client, which reads the same saved session.
  async function fetchAndReplaceClient(address: RequestInfo | URL, request?: RequestInit) {
    try {
      return await fetchKeepingSession(address, request);
    } catch (error) {
      if (isRenewal(address) && supabaseClient === client) discardSupabaseClient();
      throw error;
    }
  }
}

// The library deletes the session after any refused renewal, even a temporary one. Failing like
// a lost connection makes it keep the session, unless Supabase says it is no longer valid.
async function fetchKeepingSession(address: RequestInfo | URL, request?: RequestInit) {
  const response = await fetchWithTimeLimit(address, request);
  if (isRenewal(address) && !response.ok && !(await isSessionInvalid(response))) {
    throw new Error('The session could not be renewed for now.');
  }
  return response;
}

function isRenewal(address: RequestInfo | URL) {
  return String(address).includes('grant_type=refresh_token');
}

async function isSessionInvalid(response: Response) {
  const body = await response
    .clone()
    .json()
    .catch(() => null);
  return INVALID_SESSION_CODES.includes(body?.code);
}

// Without a limit, a request on a bad connection could wait forever.
function fetchWithTimeLimit(address: RequestInfo | URL, request?: RequestInit) {
  const cancellation = new AbortController();
  setTimeout(() => cancellation.abort(), REQUEST_TIME_LIMIT);
  return fetch(address, { ...request, signal: cancellation.signal });
}
