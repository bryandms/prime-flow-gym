import { SESSION_KEY, sessionStorage } from './stored-session';
import { discardSupabaseClient } from './supabase-client';

export async function endSession() {
  discardSupabaseClient();
  await sessionStorage.removeItem(SESSION_KEY);
}
