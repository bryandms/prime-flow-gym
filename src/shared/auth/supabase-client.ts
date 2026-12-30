import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { SESSION_KEY, sessionStorage } from './stored-session';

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
  supabaseClient ??= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      storage: sessionStorage,
      storageKey: SESSION_KEY,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: { fetch: fetchKeepingSession },
  });
  return supabaseClient;
}

// The library deletes the session after any refused renewal, even a temporary one. Failing like
// a lost connection makes it keep the session, unless Supabase says it is no longer valid.
async function fetchKeepingSession(address: RequestInfo | URL, request?: RequestInit) {
  const response = await fetchWithTimeLimit(address, request);
  const isRenewal = String(address).includes('grant_type=refresh_token');
  if (isRenewal && !response.ok && !(await isSessionInvalid(response))) {
    throw new Error('The session could not be renewed for now.');
  }
  return response;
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
