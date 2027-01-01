/** Simulates the Supabase endpoints the app uses, so requests never leave the computer. */
import { randomUUID } from 'node:crypto';

export const account = { email: 'persona@example.com', password: 'correct-password' };

type ServerRow = { id: string; created_at: string; updated_at: string };

type DeletableRow = ServerRow & { deleted_at: string | null };

type ServerRoutine = DeletableRow & { name: string; is_available: boolean };

type ServerExercise = ServerRow & {
  name: string;
  type: string;
  /** Tests that are not about the technique leave it out, which the phone reads as null. */
  instructions?: string | null;
  video_url?: string | null;
  notes?: string | null;
};

type ServerRoutineExercise = DeletableRow & {
  routine_id: string;
  exercise_id: string;
  position: number;
  rest_seconds: number | null;
};

type ServerPlannedSet = DeletableRow & {
  routine_exercise_id: string;
  position: number;
  reps: number | null;
  duration_seconds: number | null;
  is_to_failure: boolean;
  weight: number | null;
  weight_unit: string;
};

type ServerWorkout = DeletableRow & {
  routine_id: string;
  routine_name: string;
  started_at: string;
  finished_at: string;
};

type ServerWorkoutExercise = ServerRow & {
  workout_id: string;
  exercise_id: string;
  name: string;
  type: string;
  position: number;
};

type ServerWorkoutSet = ServerRow & {
  workout_exercise_id: string;
  position: number;
  planned_reps: number | null;
  planned_duration_seconds: number | null;
  is_to_failure: boolean;
  planned_weight: number | null;
  weight_unit: string;
  reps: number | null;
  duration_seconds: number | null;
  weight: number | null;
  completed_at: string | null;
  corrected_at: string | null;
};

type ServerWorkoutIncident = ServerRow & {
  workout_exercise_id: string;
  reason: string;
  notes: string | null;
};

type Changes = {
  routines: ServerRoutine[];
  exercises: ServerExercise[];
  routine_exercises: ServerRoutineExercise[];
  planned_sets: ServerPlannedSet[];
  workouts: ServerWorkout[];
  workout_exercises: ServerWorkoutExercise[];
  workout_sets: ServerWorkoutSet[];
  workout_incidents: ServerWorkoutIncident[];
};

type Upload = { changes: Changes; phone_time: string };

export let serverRoutines: ServerRoutine[] = [];
export let serverExercises: ServerExercise[] = [];
export let serverRoutineExercises: ServerRoutineExercise[] = [];
export let serverPlannedSets: ServerPlannedSet[] = [];
export let serverWorkouts: ServerWorkout[] = [];
export let serverWorkoutExercises: ServerWorkoutExercise[] = [];
export let serverWorkoutSets: ServerWorkoutSet[] = [];
export let serverWorkoutIncidents: ServerWorkoutIncident[] = [];

const REASONS = ['out_of_service', 'equipment_busy', 'not_done', 'other'];

type Numbering = { content: string; serverSeq: number };

/** The `server_seq` of each row. It never starts over, like the sequence of the real server. */
const numberings = new Map<ServerRow, Numbering>();
let lastServerSeq = 0;

/** How far the clock of the phone is ahead of the one of the server. */
let phoneClockLead = 0;

/** The date that each changed one got the first time, like `gym.limited_dates`. */
const givenDates = new Map<string, string>();

/** What each download returned, from oldest to newest. */
let downloads: Changes[] = [];

/** The refresh tokens of the session, from oldest to newest. Only the last one is active. */
let refreshTokens: string[] = [];

/** Whether another phone with the same account still has its session. */
let isOtherDeviceSignedIn = true;

export function startSupabaseServer() {
  serverRoutines = [];
  serverExercises = [];
  serverRoutineExercises = [];
  serverPlannedSets = [];
  serverWorkouts = [];
  serverWorkoutExercises = [];
  serverWorkoutSets = [];
  serverWorkoutIncidents = [];
  numberings.clear();
  phoneClockLead = 0;
  givenDates.clear();
  downloads = [];
  refreshTokens = ['refresh-token'];
  isOtherDeviceSignedIn = true;
  const serverRequests = jest.spyOn(globalThis, 'fetch').mockClear();
  serverRequests.mockImplementation(async (address, request) => {
    const { pathname, searchParams } = new URL(String(address));
    if (pathname === '/rest/v1/rpc/push_changes_v12') return receiveChanges(request);
    if (pathname === '/rest/v1/rpc/pull_changes_v10') return sendChanges(request);
    if (pathname === '/auth/v1/logout') return endSessions(searchParams.get('scope'), request);
    const grantType = pathname === '/auth/v1/token' && searchParams.get('grant_type');
    if (grantType === 'refresh_token') return renewSession(request);
    if (grantType !== 'password') {
      throw new Error(`Unexpected request: ${address}`);
    }

    const { email, password } = JSON.parse(String(request?.body));
    const isAccount = email === account.email && password === account.password;
    return isAccount ? respond(200, startSession()) : respond(400, invalidCredentials);
  });
}

function startSession() {
  refreshTokens = [randomUUID()];
  return newSession();
}

/**
 * Like Supabase, each renewal replaces the refresh token. Reusing the one before the active token
 * returns the active one, and reusing an older one ends the session. Supabase also accepts any
 * reuse within 10 seconds, which is not simulated: being stricter hides no problem.
 */
function renewSession(request?: RequestInit) {
  const { refresh_token: refreshToken } = JSON.parse(String(request?.body));
  const position = refreshTokens.indexOf(refreshToken);
  if (position === -1) {
    return respond(400, { code: 'refresh_token_not_found', message: 'Invalid Refresh Token' });
  }

  const renewalsSince = refreshTokens.length - 1 - position;
  if (renewalsSince > 1) {
    refreshTokens = [];
    return respond(400, { code: 'refresh_token_already_used', message: 'Invalid Refresh Token' });
  }

  if (renewalsSince === 0) refreshTokens.push(randomUUID());
  return respond(200, newSession());
}

/** Like Supabase, it needs a token that has not expired, and ends every session by default. */
function endSessions(scope: string | null, request?: RequestInit) {
  if (!isAuthorized(new Headers(request?.headers))) {
    return respond(403, { code: 'bad_jwt', message: 'invalid JWT' });
  }
  if (scope !== 'others') refreshTokens = [];
  if (scope !== 'local') isOtherDeviceSignedIn = false;
  return new Response(null, { status: 204 });
}

/** The phone that the tests use, and another one with the same account. */
export function listActiveSessions() {
  return [
    ...(refreshTokens.length > 0 ? ['this device'] : []),
    ...(isOtherDeviceSignedIn ? ['another device'] : []),
  ];
}

/**
 * Follows the rules of `gym.push_changes_v12`: everything is saved or nothing is. The newest version
 * of each row wins, and its deletion always wins. Only the technique of an exercise can change, not its
 * name or type. Workouts are only added, except their deletion and the corrections of their sets, where
 * the newest one wins.
 * Only finished workouts are accepted, and an incident only together with its exercise.
 * The dates of a phone with its clock at least a minute ahead are corrected, and any other future date
 * becomes the one of the server. A date sent again gets the same one.
 */
function receiveChanges(request?: RequestInit) {
  const headers = new Headers(request?.headers);
  if (!isAuthorized(headers)) return respond(401, { message: 'permission denied' });
  if (headers.get('Content-Profile') !== 'gym') throw new Error('Unexpected schema');

  const { changes: sentChanges, phone_time: phoneTime }: Upload = JSON.parse(String(request?.body));
  if (Number.isNaN(Date.parse(phoneTime))) throw new Error('Unexpected time of the phone');
  const changes = withRightDates(sentChanges, Date.parse(phoneTime) - Date.parse(readServerDate()));
  if (hasMissingParent(changes)) {
    return respond(409, { code: '23503', message: 'violates foreign key constraint' });
  }

  const hasSetWithoutUnit = changes.planned_sets.some((row) => !row.weight_unit);
  const hasSetWithoutMark = [...changes.planned_sets, ...changes.workout_sets].some(
    (row) => typeof row.is_to_failure !== 'boolean',
  );
  const hasWorkoutInProgress = changes.workouts.some((row) => !row.finished_at);
  if (hasSetWithoutUnit || hasSetWithoutMark || hasWorkoutInProgress) {
    return respond(400, { code: '23502', message: 'violates not-null constraint' });
  }

  const hasRestOutOfRange = changes.routine_exercises.some(
    ({ rest_seconds: rest }) => rest !== null && (rest < 15 || rest > 600),
  );
  const hasInvalidResult =
    changes.planned_sets.some(
      (set) => countValues(set.reps, set.duration_seconds) !== countTargets(set),
    ) ||
    changes.workout_sets.some(
      (set) =>
        countValues(set.planned_reps, set.planned_duration_seconds) !== countTargets(set) ||
        countValues(set.reps, set.duration_seconds) !== countValues(set.completed_at),
    );
  const hasInvalidIncident = changes.workout_incidents.some(
    ({ reason, notes }) => !REASONS.includes(reason) || (notes !== null && notes.length > 500),
  );
  const hasInvalidTechnique = changes.exercises.some(
    ({ instructions, video_url: videoUrl, notes }) =>
      (instructions ?? '').length > 2_000 ||
      (videoUrl ?? '').length > 2_000 ||
      (notes ?? '').length > 500 ||
      !/^https?:\/\//i.test(videoUrl ?? 'https://'),
  );
  if (hasRestOutOfRange || hasInvalidResult || hasInvalidIncident || hasInvalidTechnique) {
    return respond(400, { code: '23514', message: 'violates check constraint' });
  }

  const newIncidents = changes.workout_incidents.filter(
    (incident) => !serverWorkoutExercises.some(({ id }) => id === incident.workout_exercise_id),
  );
  saveNewestRows(serverRoutines, changes.routines);
  addMissingRows(serverExercises, changes.exercises);
  saveNewestTechniques(changes.exercises);
  saveNewestRows(serverRoutineExercises, changes.routine_exercises);
  saveNewestRows(serverPlannedSets, changes.planned_sets);
  addMissingRows(serverWorkouts, changes.workouts);
  saveDeletions(serverWorkouts, changes.workouts);
  addMissingRows(serverWorkoutExercises, changes.workout_exercises);
  addMissingRows(serverWorkoutSets, changes.workout_sets);
  saveNewestCorrections(changes.workout_sets);
  addMissingRows(serverWorkoutIncidents, newIncidents);
  return new Response(null, { status: 204 });
}

/**
 * Only after `movePhoneClockAhead`. In the other tests both clocks are the same and hardly move, so the
 * app dates quick edits some milliseconds later, which the real server already reached on arrival.
 * The real server also keeps the order of the edits when an upload is slow, which is not simulated.
 */
function withRightDates(changes: Changes, clockLead: number): Changes {
  if (phoneClockLead === 0) return changes;
  const correctRow = <Row extends ServerRow>(row: Row) => correctDates(row, clockLead);
  return {
    ...changes,
    routines: changes.routines.map(correctRow),
    exercises: changes.exercises.map(correctRow),
    routine_exercises: changes.routine_exercises.map(correctRow),
    planned_sets: changes.planned_sets.map(correctRow),
    workouts: changes.workouts.map(correctRow),
    workout_sets: changes.workout_sets.map(correctRow),
  };
}

function correctDates<Row extends ServerRow>(row: Row, clockLead: number): Row {
  const correctedColumns = ['updated_at', 'deleted_at', 'corrected_at'];
  const values = Object.entries(row).map(([column, value]) => [
    column,
    correctedColumns.includes(column) && value
      ? correctDate({ rowId: row.id, sentDate: value }, clockLead)
      : value,
  ]);
  return Object.fromEntries(values);
}

type SentDate = { rowId: string; sentDate: string };

function correctDate({ rowId, sentDate }: SentDate, clockLead: number) {
  const sentDateOfRow = `${rowId} ${sentDate}`;
  const firstGivenDate = givenDates.get(sentDateOfRow);
  if (firstGivenDate) return firstGivenDate;

  const correction = clockLead >= 60_000 ? clockLead : 0;
  const rightTime = Math.min(Date.parse(sentDate) - correction, Date.parse(readServerDate()));
  if (rightTime === Date.parse(sentDate)) return sentDate;
  const givenDate = new Date(rightTime).toISOString();
  givenDates.set(sentDateOfRow, givenDate);
  return givenDate;
}

/** The right time, also when the clock of the phone is ahead. */
export function readServerDate() {
  return new Date(Date.now() - phoneClockLead).toISOString();
}

export function movePhoneClockAhead(milliseconds: number) {
  jest.setSystemTime(Date.now() + milliseconds);
  phoneClockLead += milliseconds;
}

/** Only a set to failure has none. */
function countTargets(set: { is_to_failure: boolean }) {
  return set.is_to_failure ? 0 : 1;
}

function countValues(...values: unknown[]) {
  return values.filter((value) => value !== null).length;
}

function hasMissingParent(changes: Changes) {
  const routineIds = listIds(serverRoutines, changes.routines);
  const exerciseIds = listIds(serverExercises, changes.exercises);
  const routineExerciseIds = listIds(serverRoutineExercises, changes.routine_exercises);
  const workoutIds = listIds(serverWorkouts, changes.workouts);
  const workoutExerciseIds = listIds(serverWorkoutExercises, changes.workout_exercises);
  return (
    changes.routine_exercises.some(
      (row) => !routineIds.has(row.routine_id) || !exerciseIds.has(row.exercise_id),
    ) ||
    changes.planned_sets.some((row) => !routineExerciseIds.has(row.routine_exercise_id)) ||
    changes.workouts.some((row) => !routineIds.has(row.routine_id)) ||
    changes.workout_exercises.some(
      (row) => !workoutIds.has(row.workout_id) || !exerciseIds.has(row.exercise_id),
    ) ||
    changes.workout_sets.some((row) => !workoutExerciseIds.has(row.workout_exercise_id)) ||
    changes.workout_incidents.some((row) => !workoutExerciseIds.has(row.workout_exercise_id))
  );
}

function listIds(savedRows: ServerRow[], newRows: ServerRow[]) {
  return new Set([...savedRows, ...newRows].map(({ id }) => id));
}

function addMissingRows<Row extends ServerRow>(savedRows: Row[], newRows: Row[]) {
  for (const newRow of newRows) {
    if (!savedRows.some(({ id }) => id === newRow.id)) savedRows.push(newRow);
  }
}

function saveDeletions(savedRows: DeletableRow[], changes: DeletableRow[]) {
  for (const { id, updated_at, deleted_at } of changes) {
    const savedRow = savedRows.find((row) => row.id === id)!;
    if (deleted_at && !savedRow.deleted_at) Object.assign(savedRow, { updated_at, deleted_at });
  }
}

function saveNewestTechniques(changes: ServerExercise[]) {
  for (const { id, instructions, video_url, notes, updated_at } of changes) {
    const savedExercise = serverExercises.find((exercise) => exercise.id === id)!;
    if (Date.parse(updated_at) > Date.parse(savedExercise.updated_at)) {
      Object.assign(savedExercise, { instructions, video_url, notes, updated_at });
    }
  }
}

function saveNewestCorrections(changes: ServerWorkoutSet[]) {
  for (const change of changes) {
    const { id, reps, duration_seconds, weight, completed_at, corrected_at, updated_at } = change;
    const savedSet = serverWorkoutSets.find((set) => set.id === id)!;
    const savedDate = savedSet.corrected_at ? Date.parse(savedSet.corrected_at) : -Infinity;
    if (corrected_at && Date.parse(corrected_at) > savedDate) {
      Object.assign(savedSet, {
        reps,
        duration_seconds,
        weight,
        completed_at,
        corrected_at,
        updated_at,
      });
    }
  }
}

function saveNewestRows<Row extends DeletableRow>(savedRows: Row[], changes: Row[]) {
  for (const change of changes) {
    const savedRow = savedRows.find(({ id }) => id === change.id);
    if (!savedRow) savedRows.push(change);
    else if (replaces(change, savedRow)) Object.assign(savedRow, change);
  }
}

function replaces(change: DeletableRow, savedRow: DeletableRow) {
  if (savedRow.deleted_at) return false;
  if (change.deleted_at) return true;
  return Date.parse(change.updated_at) > Date.parse(savedRow.updated_at);
}

/** Like `gym.pull_changes_v10`, replies with the rows changed after the cursor, in no order. */
function sendChanges(request?: RequestInit) {
  const headers = new Headers(request?.headers);
  if (!isAuthorized(headers)) return respond(401, { message: 'permission denied' });
  if (headers.get('Content-Profile') !== 'gym') throw new Error('Unexpected schema');

  const { previous_cursor: previousCursor } = JSON.parse(String(request?.body));
  if (typeof previousCursor !== 'number') throw new Error('Unexpected cursor');
  numberChanges();
  const changes: Changes = {
    routines: listChangedRows(serverRoutines, previousCursor),
    exercises: listChangedRows(serverExercises, previousCursor),
    routine_exercises: listChangedRows(serverRoutineExercises, previousCursor),
    planned_sets: listChangedRows(serverPlannedSets, previousCursor),
    workouts: listChangedRows(serverWorkouts, previousCursor),
    workout_exercises: listChangedRows(serverWorkoutExercises, previousCursor),
    workout_sets: listChangedRows(serverWorkoutSets, previousCursor),
    workout_incidents: listChangedRows(serverWorkoutIncidents, previousCursor),
  };
  downloads.push(changes);
  const cursor = Math.max(
    previousCursor,
    ...[...numberings.values()].map(({ serverSeq }) => serverSeq),
  );
  return respond(200, { cursor, ...changes });
}

/** Tests change the rows directly, so the changes get their numbers when a download asks for them. */
function numberChanges() {
  const rows = [
    serverRoutines,
    serverExercises,
    serverRoutineExercises,
    serverPlannedSets,
    serverWorkouts,
    serverWorkoutExercises,
    serverWorkoutSets,
    serverWorkoutIncidents,
  ].flat();
  for (const row of rows) {
    const content = JSON.stringify(row);
    if (numberings.get(row)?.content === content) continue;
    numberings.set(row, { content, serverSeq: ++lastServerSeq });
  }
}

function listChangedRows<Row extends ServerRow>(rows: Row[], previousCursor: number) {
  return rows
    .filter((row) => numberings.get(row)!.serverSeq > previousCursor)
    .map(withPostgresDates)
    .reverse();
}

function withPostgresDates<Row extends ServerRow>(row: Row): Row {
  const values = Object.entries(row).map(([column, value]) => [
    column,
    column.endsWith('_at') && value ? asPostgresDate(value) : value,
  ]);
  return Object.fromEntries(values);
}

function isAuthorized(headers: Headers) {
  return headers.get('Authorization') === 'Bearer access-token';
}

/** Postgres drops the final zeros and writes the time zone as an offset. */
function asPostgresDate(date: string) {
  return date.replace(/\.?0*Z$/, '+00:00');
}

export function countDownloads() {
  return jest.mocked(fetch).mock.calls.filter(([address]) => isDownload(address)).length;
}

function isDownload(address: RequestInfo | URL) {
  return String(address).includes('/rest/v1/rpc/pull_changes_v10');
}

/** The rows the last download returned. */
export function lastDownload() {
  return downloads.at(-1)!;
}

/** The names of the routines sent in each upload, even in those that failed. */
export function listUploads(): string[][] {
  return readUploads().map(({ routines }) => routines.map(({ name }) => name));
}

/** The ids of the workouts in each upload that had any, even in those that failed. */
export function listWorkoutUploads(): string[][] {
  return readUploads()
    .filter(({ workouts }) => workouts.length > 0)
    .map(({ workouts }) => workouts.map(({ id }) => id));
}

export function lastUpload() {
  return readUploads().at(-1)!;
}

function readUploads(): Changes[] {
  return jest
    .mocked(fetch)
    .mock.calls.filter(([address]) => isUpload(address))
    .map(([, request]) => JSON.parse(String(request?.body)).changes);
}

function isUpload(address: RequestInfo | URL) {
  return String(address).includes('/rest/v1/rpc/push_changes_v12');
}

export function countSignInRequests() {
  return jest
    .mocked(fetch)
    .mock.calls.filter(([address]) => String(address).includes('/auth/v1/token')).length;
}

const invalidCredentials = {
  code: 400,
  error_code: 'invalid_credentials',
  msg: 'Invalid login credentials',
};

function newSession() {
  return {
    access_token: 'access-token',
    refresh_token: refreshTokens.at(-1),
    token_type: 'bearer',
    expires_in: 3_600,
    user: { id: 'f3b0c1de-0000-4000-8000-000000000001', email: account.email },
  };
}

function respond(status: number, body: object) {
  return new Response(JSON.stringify(body), { status });
}

/** Makes every request fail, until the returned function is called. */
export function loseConnection() {
  const answerRequest = jest.mocked(fetch).getMockImplementation()!;
  jest.mocked(fetch).mockRejectedValue(new TypeError('Network request failed'));
  return () => {
    jest.mocked(fetch).mockImplementation(answerRequest);
  };
}

/** Refuses every request for a while, like Supabase does after too many. */
export function limitRequests() {
  const limitReached = { code: 'over_request_rate_limit', message: 'Request rate limit reached' };
  jest.mocked(fetch).mockImplementation(async () => respond(429, limitReached));
}

/** Like Supabase before its migration for downloads runs. */
export function refuseDownloads() {
  const answerRequest = jest.mocked(fetch).getMockImplementation()!;
  const functionNotFound = { code: 'PGRST202', message: 'Could not find the function' };
  jest
    .mocked(fetch)
    .mockImplementation(async (address, request) =>
      isDownload(address) ? respond(404, functionNotFound) : answerRequest(address, request),
    );
}

export function breakServer() {
  jest.mocked(fetch).mockResolvedValue(respond(500, { msg: 'Internal server error' }));
}

/** Makes requests wait, like a slow connection would, until the returned function is called. */
export function pauseServer() {
  return pauseRequests(() => true);
}

/** Makes only uploads wait, so downloads end first. */
export function pauseUploads() {
  return pauseRequests(isUpload);
}

function pauseRequests(isPaused: (address: RequestInfo | URL) => boolean) {
  const { promise, resolve } = Promise.withResolvers<void>();
  const answerRequest = jest.mocked(fetch).getMockImplementation()!;
  jest.mocked(fetch).mockImplementation(async (address, request) => {
    if (isPaused(address)) await promise;
    return answerRequest(address, request);
  });
  return resolve;
}

/** Handles downloads at once but delays their replies, until the returned function is called. */
export function delayDownloads() {
  const { promise, resolve } = Promise.withResolvers<void>();
  const answerRequest = jest.mocked(fetch).getMockImplementation()!;
  jest.mocked(fetch).mockImplementation(async (address, request) => {
    const reply = await answerRequest(address, request);
    if (isDownload(address)) await promise;
    return reply;
  });
  return resolve;
}

/** Leaves only the next download waiting, until it is told to answer or to fail. */
export function holdNextDownload() {
  return holdNextRequest(isDownload);
}

/** Leaves only the next session renewal waiting, until it is told to answer or to fail. */
export function holdNextRenewal() {
  return holdNextRequest((address) => String(address).includes('grant_type=refresh_token'));
}

function holdNextRequest(isExpected: (address: RequestInfo | URL) => boolean) {
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  const answerRequest = jest.mocked(fetch).getMockImplementation()!;
  let isHeld = false;
  jest.mocked(fetch).mockImplementation(async (address, request) => {
    if (isExpected(address) && !isHeld) {
      isHeld = true;
      await promise;
    }
    return answerRequest(address, request);
  });
  return { answer: resolve, fail: () => reject(new TypeError('Network request failed')) };
}

/** Handles requests but loses their replies, until the returned function is called. */
export function loseReplies() {
  const answerRequest = jest.mocked(fetch).getMockImplementation()!;
  jest.mocked(fetch).mockImplementation(async (address, request) => {
    await answerRequest(address, request);
    throw new TypeError('Network request failed');
  });
  return () => {
    jest.mocked(fetch).mockImplementation(answerRequest);
  };
}

/** Never answers, so requests only end when the app cancels them. Returns how to answer new ones. */
export function silenceServer() {
  const answerRequest = jest.mocked(fetch).getMockImplementation()!;
  jest.mocked(fetch).mockImplementation(
    (_address, request) =>
      new Promise((_resolve, reject) => {
        request?.signal?.addEventListener('abort', () => reject(new Error('Request cancelled')));
      }),
  );
  return () => {
    jest.mocked(fetch).mockImplementation(answerRequest);
  };
}
