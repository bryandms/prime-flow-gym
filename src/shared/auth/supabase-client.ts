import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { SESSION_KEY, sessionStorage } from './stored-session';

// Both values are public: they ship in the app, and row level security protects the data.
const SUPABASE_URL = 'https://yubebsvjficojdnffxaa.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Tgbc9K0XG69tqQNkeHP7DA_4_2vCL88';

const REQUEST_TIME_LIMIT = 15_000;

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
    global: { fetch: fetchWithTimeLimit },
  });
  return supabaseClient;
}

// Without a limit, a request on a bad connection could wait forever.
function fetchWithTimeLimit(address: RequestInfo | URL, request?: RequestInit) {
  const cancellation = new AbortController();
  setTimeout(() => cancellation.abort(), REQUEST_TIME_LIMIT);
  return fetch(address, { ...request, signal: cancellation.signal });
}
