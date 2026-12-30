/** Simulates Supabase's sign-in endpoint, so requests never leave the computer. */
export const account = { email: 'persona@example.com', password: 'correct-password' };

export function startAuthServer() {
  const serverRequests = jest.spyOn(globalThis, 'fetch').mockClear();
  serverRequests.mockImplementation(async (address, request) => {
    const { pathname, searchParams } = new URL(String(address));
    if (pathname !== '/auth/v1/token' || searchParams.get('grant_type') !== 'password') {
      throw new Error(`Unexpected request: ${address}`);
    }

    const { email, password } = JSON.parse(String(request?.body));
    const isAccount = email === account.email && password === account.password;
    return isAccount ? respond(200, newSession()) : respond(400, invalidCredentials);
  });
}

const invalidCredentials = {
  code: 400,
  error_code: 'invalid_credentials',
  msg: 'Invalid login credentials',
};

function newSession() {
  return {
    access_token: 'access-token',
    refresh_token: 'refresh-token',
    token_type: 'bearer',
    expires_in: 3_600,
    user: { id: 'f3b0c1de-0000-4000-8000-000000000001', email: account.email },
  };
}

function respond(status: number, body: object) {
  return new Response(JSON.stringify(body), { status });
}

export function loseConnection() {
  jest.mocked(fetch).mockRejectedValue(new TypeError('Network request failed'));
}

export function breakServer() {
  jest.mocked(fetch).mockResolvedValue(respond(500, { msg: 'Internal server error' }));
}

/** Makes requests wait, like a slow connection would, until the returned function is called. */
export function pauseServer() {
  const { promise, resolve } = Promise.withResolvers<void>();
  const answerRequest = jest.mocked(fetch).getMockImplementation()!;
  jest.mocked(fetch).mockImplementation(async (address, request) => {
    await promise;
    return answerRequest(address, request);
  });
  return resolve;
}

/** Never answers, so requests only end when the app cancels them. */
export function silenceServer() {
  jest.mocked(fetch).mockImplementation(
    (_address, request) =>
      new Promise((_resolve, reject) => {
        request?.signal?.addEventListener('abort', () => reject(new Error('Request cancelled')));
      }),
  );
}
