# PrimeFlow Gym

Offline-first mobile app to manage gym routines, log workouts and review history. Part of the PrimeFlow ecosystem; future apps (Nutrition, Sleep, Water) will share its user identity and visual language, each from its own repo.

What the app must do, and the link to the approved mockups: [`docs/requirements.md`](docs/requirements.md). Read it before refining a story, and update it when Bryan changes a requirement.

## Way of working ([hola-ai](https://github.com/nschurmann/hola-ai))

`/backlog` → `/story` → `/pair`, or `/backlog` → `/deliver` to build a story with agents. Bryan types these commands.

- Small, functional vertical slices. Never split work by layer.
- Do not start building without Bryan's explicit approval.
- In `/pair`: one test → red → minimum code → green, then stop and wait.
- In `/pair`, Bryan makes the commits and opens the PRs. Claude suggests commit messages and PR text.
- In `/deliver`, Bryan approves the story before it is built and reviews the PR. Agents commit on their own branch and open the PR as the project's GitHub App, through `scripts/as-bot.mjs`.
- Only Bryan merges, runs SQL in Supabase and approves PRs.
- The backlog lives in this repo's GitHub issues, one per story. Claude keeps them updated: criteria and plan after `/story`, `in progress` label when building starts, checkboxes as criteria are met, label removed after the merge. Scope changes need Bryan's OK first.
- PR descriptions include `Closes #N`.
- Code, issues and PRs in English. UI copy in Spanish.
- Names in code are full, meaningful words. No single letters or unpronounceable abbreviations, not even in callbacks or tests.
- Numbers of 1,000 or more use separators (`1_000`), except years.
- Follow [clean-code-typescript](https://github.com/labs42io/clean-code-typescript) where it fits: functions do one thing, take two arguments or fewer and sit below their caller; throw `Error`; no dead code or redundant comments. Its class and SOLID sections don't apply: we use functions. Only exception: a library that requires a class.
- Run `pnpm check` before suggesting a commit.
- No personal health data or secrets in the repo.

The sections below are agreed direction, not work to do up front. Build each piece inside the first story that needs it.

## Stack

- Expo SDK 58, React Native, strict TypeScript (no `any`), Expo Router, pnpm (never npm or yarn).
- Expo SQLite (local source of truth), Supabase (Auth, Postgres), Zod. No ORM, no global state library.
- Forms use React Hook Form with a Zod schema; only validated data reaches the database.
- Android first, distributed as an APK, without breaking iOS. `applicationId`: `com.primeflow.gym`.
- Check the official docs before using an Expo, Supabase or FSD feature.
- Keep ESLint on 9 and TypeScript on 6.0 until the lint plugins Expo uses support newer versions.
- Native libraries follow the versions of Expo's SDK template; the overrides in `pnpm-workspace.yaml` pin the ones pnpm installs on its own. After changing them, run prebuild with `--clean`.
- `pnpm apk` builds the signed APK on this Mac. `android/` and `ios/` are generated, never committed.
- The version is written only in `app.json`. `app.config.ts` calculates Android's `versionCode` from it, and `package.json` has none.

## Release a version

1. Raise `version` in `app.json`: three numbers up to 999. It can never go down, or Android refuses the update.
2. Add its section to `CHANGELOG.md`, above the others. The heading is only `## ` and the version, because the app links to it: the date goes below. The link has no dots, so 1.11.0 cannot follow 1.1.10: `pnpm apk` stops when two versions share it. With new migrations, list them under "Before updating".
3. Bryan runs those migrations in Supabase.
4. `pnpm apk`. It stops if the changelog lacks the version, or if Supabase lacks a function that `src` calls with `.rpc(`. It reads the name and the parameters from the code, so write them as literals in the call. It asks without a session and with GET, which is read-only, so functions must stay without permission for anonymous users. It does not notice a migration that adds no function.
5. After the merge, create the tag `v` + version and its GitHub release on the merge commit, with the bot. Its text is the section of the changelog, with full links. Never attach the APK: it has the Supabase project of Bryan.

## Architecture (Feature-Sliced Design, checked with Steiger)

- `app/`: Expo Router routes only, thin re-exports. Never create `src/app/`: Expo would ignore `app/`.
- `src/_app`, `src/_pages`, `src/features`, `src/entities`, `src/shared`.
- Pages first: code starts in its page and moves down a layer only when reused.
- Business logic stays out of UI components.
- File and folder names use kebab-case, except names a tool requires, such as `_layout.tsx`. Code keeps PascalCase for components and camelCase for functions.
- Colours, fonts, font sizes, spacing and border radius come from `shared/ui` (`theme.ts`), never hard-coded in a screen.
- `assets/logo.svg` is the source of the logo. After changing it, make again the PNGs next to it, rendering it with each viewBox (headless Chrome works, without a new dependency): `logo.png` 512 px, `25 25 58 58`; `icon.png` 1024 px, `12 12 84 84`, opaque on `#17191c`; `adaptive-foreground.png` and `adaptive-monochrome.png` 1024 px, `-9 -9 126 126`; `notification-icon.png` 96 px, `22 22 64 64`. All but `icon.png` are transparent, and the monochrome and notification ones are all white (`#ffffff`). `docs/assets/branding/logo.svg` is the one of the README, on a rounded `#17191c` square, because the white parts are not seen on a white page: change it too.
- Load data on focus with `useIsFocused` + `useEffect`; `useFocusEffect` does not run on screens revealed by `Stack.Protected` (expo-router 58.1.2).
- `shared/sync` knows nothing about the gym domain; `_app` registers the tables.

## Domain model

- Definition: `exercises`. Configuration: `routines`, `routine_exercises`, `planned_sets`. Execution: `workouts`, `workout_exercises`, `workout_incidents`. Results: `workout_sets`.
- Routines are never tied to weekdays.
- Starting a workout copies names, types, instructions, rest and planned values. Later routine changes never alter history, and editing history never alters routines.
- Planned and actual values live in separate columns.
- Each set is configured on its own: reps (optional weight) or time (optional weight). "To failure" is a flag per set, for reps or time, never for cardio: `is_to_failure` in `planned_sets`, copied to `workout_sets` when starting. Cardio is a single timed set, without weight.
- `exercises.type` is `reps`, `time` or `cardio` (`shared/exercise-type`). It never changes once saved, so the history cannot mix them. A set has reps or a duration, never both: the other column is null, also in the results. A set to failure has neither planned, only in its result. Supabase checks it.
- Weight is stored as entered (value + kg/lb), and each set has its own unit. The whole set wins a conflict, so a weight never takes the unit of another device. Choosing a unit in a routine changes every set without converting. Duration is stored in seconds, without a display unit: it is always shown as `min:s`.
- During a workout, choosing a unit applies to the pending sets of that exercise, without converting. It is saved at once in `workout_exercises.chosen_unit`, null until then, when each set keeps its own. `workout_sets.weight_unit` is the unit of the result, and the one of the plan while the set is not done; `planned_weight_unit` always keeps the one of the plan, and marking a set as not done returns to it. `chosen_unit` and `planned_weight_unit` are only on the phone, so a downloaded set has no unit of its plan, and in Supabase a set planned in one unit and done in another loses it. No screen shows it after finishing.
- Finishing a workout gives the chosen unit to the sets left undone without a planned weight, because the history corrects them in their `weight_unit` (`keepChosenUnits`). Accepted limit: one left undone with a planned weight keeps the unit of its plan, so it is corrected in that unit.
- Starting a workout copies the unit of the plan, or the one of the last weight logged for the exercise when none of its sets has a weight (`findLastUnit`).
- During a workout, exercises can be started, left unfinished and resumed in any order. The routine order is only a suggestion.
- A skipped exercise stays in the workout with its reason: a row in `workout_incidents`, one per exercise at most, with the id of its workout exercise. Resuming it deletes the row, only in a workout in progress. It counts as skipped even with done sets, never as completed, and its other sets are not pending (`PENDING_SETS`, `findExerciseStatus`).
- The technique of an exercise is its `instructions`, `video_url` and `notes`, in `exercises`: the same in every routine, and the only part of an exercise that can change. Starting a workout copies it to `workout_exercises`, only on the phone, so a downloaded workout has none.
- Exercise videos are links, not uploads. Only `http` and `https`, checked by the app and by Supabase. They open outside the app with `openURL`, which needs no Android permission.

## Offline and sync

- Changes to routines and exercises, the end of a workout, and its corrections and deletion are saved with `saveWithBackup` (`shared/sync`), which adds their rows to the `outbox` table and uploads them in one batch with the RPC `gym.push_changes_v12`, all or nothing.
- `syncChanges` runs when opening the app, when returning to it and when the connection returns: first it downloads, then it uploads. A failed download does not prevent the upload. A download and an upload never run at the same time (`runTransfer`), because a download read before an upload and saved after it would undo the edit.
- The RPC `gym.pull_changes_v10` returns, in one reply, the rows changed after a cursor (deleted ones included) and the next cursor. The phone saves both in one transaction; the cursor lives in `recoveries`. The first download after signing in brings everything, and it is the only one whose progress and errors are shown.
- The cursor does not advance when a download brings a row with a pending change, because that change can lose on the server: the next download brings the row again.
- Screens load their data again when `useDownloadCount` changes. Open forms keep what the user wrote, and a list being reordered keeps its order until the new one is saved.
- A new synced table is added to `SYNCED_TABLES` (`src/_app/database`), after its parents, and to both RPCs. The server only adds the names and types of exercises; their technique can change but not be deleted, so `exercises` has no `deleted_at`. Their place in a routine, with its rest time, and their sets can also change and be deleted. Finished workouts, with their exercises and sets, are also only added, except the deletion of a workout and the corrections of its sets. One in progress is rejected.
- A change in what an RPC accepts or returns needs a new name. The RPCs of older APKs were deleted, because those do not know the unit of each set: their changes stay pending until the app is updated. `push_changes_v3` and `pull_changes_v3` stay for the APK from before workouts were backed up, `push_changes_v4` and `pull_changes_v4` for the one from before workouts could be corrected, which keeps showing deleted workouts, `push_changes_v5` and `pull_changes_v5` for the one from before rest times, `push_changes_v6` and `pull_changes_v6` for the one from before types, `push_changes_v7` for the one from before sets to failure, `push_changes_v8` and `pull_changes_v8` for the one from before skipped exercises, which shows them as not done, `push_changes_v9` and `pull_changes_v9` for the one from before techniques, which does not show them, `push_changes_v10` for the one from before the order could change, which keeps the order it already had, and `push_changes_v11` for the one from before the phone sent its time, until they are deleted. `push_changes_v12` calls `push_changes_v11`, so that one cannot be deleted alone. `pull_changes_v10` is also the one of the current app. The APKs up to `v6` cannot save a set without reps: once a timed or cardio exercise, or a set to failure, exists, their downloads fail until they are updated, but they keep uploading. The one of `v7` could save them and would show "null reps", so `pull_changes_v7` was deleted: it does not download until it is updated, but it keeps uploading. When one of those APKs changes a set marked as to failure, the trigger `remove_failure_mark` removes the mark, because their version has a target. `push_changes_v3` and later use `gym.push_routines`. `routine_exercises.weight_unit` stays in Supabase, unused.
- Moving an exercise (`moveExercise`) reuses the positions that the routine already has, so only the rows between its old and new place change. Two devices can repeat a position: then it also gives each exercise its own. The removed exercises move with the others, only on the phone, so undoing a removal returns it between the same ones.
- Undoing a saved deletion creates a copy with new ids, because deletions always win.
- Deleted routines, exercises of a routine, planned sets and workouts keep their row with `deleted_at`, on the phone and in Supabase. Every query that shows them leaves the deleted ones out. Removing an exercise from a routine deletes only its `routine_exercises` row.
- Login is required once, with email and password; after that the app works offline. The app has a single user, so it keeps one SQLite file.
- Signing out (`_pages/routines/api/sign-out.ts`) first uploads what is pending, unless the phone knows that it is offline. Then, with the transfers stopped (`interruptTransfers`), one transaction checks that there is no workout in progress and nothing pending (unless the user accepted losing it) and empties every table, children first (`deleteSyncedData`). The session ends last (`endSession`), so after a close midway the user is still signed in and the data is downloaded again. If Supabase refuses the session during the upload, the library deletes it and the sign-in screen opens with the data kept: `useHasPendingChanges` makes it say so. A new table that is not synced must be added to `deleteSyncedData`.
- `endSession` deletes the saved session at once and does not wait for Supabase, which revokes it with `scope: 'local'` from a client with a copy in memory. Each client has its own `createSessionStorage`: after signing out, the older ones cannot save or delete the session. Offline it cannot be revoked, but the phone keeps no copy of it.
- Data and its outbox entry are written in the same SQLite transaction, through a single write queue (`runInTransaction` in `shared/database`) using `withTransactionAsync` (the exclusive variant opens a new connection and loses `foreign_keys=ON`).
- Synced rows have: UUID `id`, `user_id`, `created_at`, `updated_at`, `deleted_at`, `server_seq`.
- Push: idempotent batch RPC, parents before children, with a per-user lock. Pull: rows with `server_seq` above the local cursor. A trigger assigns `server_seq` while holding that lock, or a batch could be skipped for ever.
- Conflicts: last `updated_at` wins per row, so a technique wins whole, and so do the position and the rest time of an exercise in a routine; deletes always win; the server caps future timestamps. `gym.limited_dates` keeps each future date and the one it got, so a change sent again after a lost reply gets the same date and does not win over a later edit (`gym.limit_date`). On the phone, a row without an outbox entry takes the version of the server.
- The phone sends its time with each upload (`phone_time`). If its clock is at least a minute ahead, `gym.correct_date` subtracts the lead from `updated_at`, `deleted_at` and `corrected_at` before the rows are saved. Under a minute, the lead looks the same as the time of the upload, so only future dates are limited. `gym.limited_dates` also keeps the dates of these phones with their lead (`clock_lead`), corrected or not: the edits of a row sent with a similar lead (less than a minute apart) keep their order, even if a slow upload arrives late. Two leads under a minute are never compared, because they can be from different phones. A date later than its own `phone_time` proves that the clock was moved back before the upload: it is limited, and kept without a lead, so it never orders others. Accepted limit: the server does not know which phone sent a date, so two phones with a similar lead, one of them of a minute or more, are taken as one, and the newer of two edits made less than a minute apart can be lost.
- `workout_sets.corrected_at` marks a correction. Only corrections replace a set on the server, and the newest one wins, so a restored device that finishes the same workout again overwrites nothing. A set that was not done keeps its row, with empty results.
- Incidents are only added together with their workout exercise, and never change. The server ignores one whose exercise it already has, and a download of the exercise replaces the one of the phone (`replacedWithParent`), so a restored device skips nothing in a workout that another one finished.
- Workouts (`workouts`, `workout_exercises`, `workout_sets`, `workout_incidents`) sync when finished, not while in progress. That is why discarding one, or removing one of its extra sets, deletes the rows. `workout_sets.is_extra` marks those sets only on the phone: Supabase and the history cannot tell them apart.
- Timers persist timestamps, never a counter. The rest is only on the phone: `workouts.rest_ends_at` is its end and `rest_exercise_id` the exercise that rests, and `workout_exercises.rest_seconds` is the copy of its rest time.
- The stopwatch counts down to a target. In a timed set to failure, which has none, the target is the longest duration (9:59:59) and the screen counts up, only because of the mark of the set (`isToFailure`, `countSecondsShown`): saving, pauses and sounds work the same. It is only on the phone too, in the `stopwatch_*` columns of `workouts`: its set, target and weight, and its end while it runs or the milliseconds left while it is paused. `completeStopwatch` (`entities/workout`) saves its set, removes it and starts the rest, in the transaction of its caller. The rest counts from the real end, which can be earlier than now.
- Nothing saves the set at 0:00 (9:59:59 when counting up) with the app closed or in the background. The focused screen does it with `useStopwatchEnd` (`features/stopwatch`), only with the app active: the list of routines, the list of exercises or an exercise. It runs at 0:00, on returning to the app and when the screen gets the focus. In the background it would remove the notification before the user sees it.
- Every change that can move or end the stopwatch or the rest, or that changes which sets are pending, calls `updateRestAlert` (`entities/workout`) after its transaction. It reads what is saved (`findAlerts`) and schedules the sounds again, or cancels them. While the stopwatch runs it schedules two ahead: the end of the set and the end of the rest that will follow it, because no JavaScript runs with the app closed.
- Each notification has its `kind` (`setEnd` or `restEnd`) and `date` in its data, and each kind has its own channel. An alarm whose date has passed is never cancelled: the set can be saved a moment before it rings, and Android would forget it. The app has no other notifications: `updateRestAlert` cancels and dismisses all those it does not know, so a new kind must be added there.
- The permission for notifications is asked for when a stopwatch or a rest starts, until the user answers once. That answer is marked in `expo-secure-store`, because on Android 13 the permission looks denied before asking too. On Android it asks with `PermissionsAndroid`: the reply of `expo-notifications` is the same after going back as after refusing. A restored phone cannot read the mark, so it asks again.
- `expo-notifications` brings permissions that the app does not use, for launcher badges, Google's install referrer and remote notifications. `blockedPermissions` in `app.json` removes them.

## Security

- Personal app with a single user. No sign-up in the app: the account is created by hand in Supabase and public sign-ups stay disabled there. RLS still applies.
- Postgres schema `gym`, RLS on every table, one policy per operation: `to authenticated` with `(select auth.uid()) = user_id`. Minimal grants, composite foreign keys including `user_id`.
- Only the publishable key ships in the app. Never the secret or service_role key.
- The URL and the publishable key of Supabase come from `.env`, which is never committed; `.env.example` lists them. `shared/auth` stops the app, and `pnpm apk` the build, when one is missing. The tests use made-up values (`test-support/setup.ts`), so neither they nor CI need a `.env`.
- Release signing key: `~/.config/prime-flow/`. Never commit it, print its password or regenerate it.
- GitHub App key: `~/.config/prime-flow-gym-bot/`. Same rules.

## Out of scope for v1

Progress charts, video uploads, the other PrimeFlow apps.
