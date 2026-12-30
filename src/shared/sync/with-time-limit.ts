import { discardSupabaseClient } from '@/shared/auth';

/** Covers the session renewal too, which the library retries for about 30 seconds. */
export async function withTimeLimit<Result>(request: Promise<Result>, timeLimit: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      // A retry would share the renewal that is still waiting.
      discardSupabaseClient();
      reject(new Error('The request took too long.'));
    }, timeLimit);
  });
  try {
    return await Promise.race([request, limit]);
  } finally {
    clearTimeout(timer);
  }
}
