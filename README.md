<div align="center">

<img src="docs/assets/branding/logo.svg" alt="PrimeFlow Gym logo: a white dumbbell with orange plates" width="128" />

# PrimeFlow Gym

**Plan your routines, log every set and review your progress, with or without internet.**

An offline-first gym tracker for Android, built with Expo and Supabase.

[![check](https://github.com/bryandms/prime-flow-gym/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/bryandms/prime-flow-gym/actions/workflows/check.yml)
[![Version](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fbryandms%2Fprime-flow-gym%2Fmain%2Fapp.json&query=%24.expo.version&label=version&color=ff7a1a)](CHANGELOG.md)
![Platform: Android](https://img.shields.io/badge/platform-Android-3ddc84)
![Expo SDK 58](https://img.shields.io/badge/Expo_SDK-58-17191c)
[![License: MIT](https://img.shields.io/badge/license-MIT-454a52)](LICENSE)

[Features](#features) · [Quick start](#quick-start) · [Architecture](#architecture) · [Build an APK](#build-a-signed-apk) · [Contributing](#contributing)

<img src="docs/assets/demos/workout.gif" alt="A workout in the app: start a routine, log sets with their rest, finish it and see it in the history" width="280" />

<sub>A real workout with demo data, shortened.</sub>

</div>

> [!NOTE]
> This is a personal app, complete for daily use. [`CHANGELOG.md`](CHANGELOG.md) has what changes in each version. It is made for Android first and has not been tested on iOS. The interface is in Spanish; the code and the documentation are in English.

## Contents

- [Overview](#overview)
- [Screens](#screens)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Quick start](#quick-start)
- [Your own Supabase project](#your-own-supabase-project)
- [Environment variables](#environment-variables)
- [Commands](#commands)
- [Build a signed APK](#build-a-signed-apk)
- [Fork and customize](#fork-and-customize)
- [Contributing](#contributing)
- [Roadmap](#roadmap)
- [License and credits](#license-and-credits)

## Overview

A gym does not always have internet, and a workout does not always go as planned: a machine is busy, a set falls short, the order changes. PrimeFlow Gym is made for that.

- **It works offline.** Sign in once. After that, everything is saved on the phone first and syncs when the connection returns.
- **It adapts to the workout.** Do the exercises in any order, leave one unfinished, skip one with a reason or add a set.
- **The history stays true.** A workout keeps a copy of what was planned, so later changes to a routine never rewrite the past.

It has one user per installation: you run it with your own Supabase project and your own account. There is no sign-up screen and no public server.

## Screens

<table>
  <tr>
    <th>Routines</th>
    <th>Set by set</th>
    <th>Log a set</th>
    <th>Rest</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/assets/screenshots/routines.png" alt="List of routines with their exercises and sets" width="200" /></td>
    <td align="center"><img src="docs/assets/screenshots/exercise-sets.png" alt="Reps and weight planned for each set, and the rest time" width="200" /></td>
    <td align="center"><img src="docs/assets/screenshots/log-set.png" alt="Logging a set, with the values of the last time" width="200" /></td>
    <td align="center"><img src="docs/assets/screenshots/rest.png" alt="Rest countdown after a set" width="200" /></td>
  </tr>
  <tr>
    <th>Stopwatch</th>
    <th>Summary</th>
    <th>History</th>
    <th>Workout detail</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/assets/screenshots/stopwatch.png" alt="Stopwatch of a timed set" width="200" /></td>
    <td align="center"><img src="docs/assets/screenshots/summary.png" alt="Summary of a finished workout" width="200" /></td>
    <td align="center"><img src="docs/assets/screenshots/history.png" alt="Past workouts by month" width="200" /></td>
    <td align="center"><img src="docs/assets/screenshots/workout-detail.png" alt="Sets done in a past workout" width="200" /></td>
  </tr>
</table>

<table>
  <tr>
    <th>Timed sets</th>
    <th>Offline changes</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/assets/demos/stopwatch.gif" alt="Starting the stopwatch of a timed set" width="200" /></td>
    <td align="center"><img src="docs/assets/demos/offline.gif" alt="A change saved without internet, which syncs when the connection returns" width="200" /></td>
  </tr>
</table>

All the images are from the real app, with demo data.

## Features

| Feature               | What you can do                                                                                                                                                            |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 📋&nbsp;**Routines**  | Create, edit and delete them, order their exercises, or mark them as not available. They are not tied to weekdays.                                                         |
| 🏋️&nbsp;**Exercises** | By reps, by time or cardio. Except in cardio, each set has its own target, an optional weight in kg or lb, and can be to failure. Exercises can be reused across routines. |
| 📖&nbsp;**Technique** | Instructions, notes and a link to a video, at hand during the workout.                                                                                                     |
| ✅&nbsp;**Workout**   | Planned values come prefilled, next to what you did last time. Correct a set, add one, or skip an exercise with its reason.                                                |
| ⏱️&nbsp;**Timers**    | The rest starts by itself after a set, and a stopwatch runs the timed ones. Both stay correct with the app closed, and the phone sounds at the end.                        |
| 📈&nbsp;**History**   | Past workouts with their sets, duration and skipped exercises. They can be corrected or deleted.                                                                           |
| 🔄&nbsp;**Sync**      | Changes upload when the connection returns, and your other devices get them when the app opens.                                                                            |

<details>
<summary><strong>How the details work</strong></summary>

- **One workout at a time.** It can be finished with pending exercises, or discarded. It exists only on its phone until it is finished.
- **Conflicts.** If two devices change the same thing, the newest change wins, and a deletion always wins.
- **Sets to failure.** They are planned without a target. In the timed ones, the stopwatch counts up.
- **Sign-out.** It uploads the pending changes, deletes the data from the phone and keeps it in Supabase. If something cannot be uploaded, it warns first.
- **Notifications.** They are scheduled on the phone, so the sound works offline. The app does not use push notifications.

The full list is in [`docs/requirements.md`](docs/requirements.md).

</details>

## Tech stack

| Area                     | Technologies                                                                     |
| ------------------------ | -------------------------------------------------------------------------------- |
| **App**                  | Expo SDK 58, React Native 0.88, React 19, TypeScript in strict mode, Expo Router |
| **Data on the phone**    | Expo SQLite (source of truth), Expo SecureStore (session)                        |
| **Backend**              | Supabase: Auth and Postgres, with row level security and SQL functions           |
| **Forms and validation** | React Hook Form, Zod                                                             |
| **Tests**                | Jest, React Native Testing Library, PGlite                                       |
| **Quality**              | ESLint, Prettier, Steiger, commitlint, Husky, GitHub Actions                     |

There is no ORM and no global state library.

## Architecture

The screens read and write only the local database. Each change to sync is saved together with an entry in an outbox, in the same transaction, and a sync step exchanges the changes with Supabase. A workout enters the outbox when it is finished.

```mermaid
flowchart LR
  subgraph phone [Phone]
    screens[Screens] <--> database[(SQLite)]
    screens -- same transaction --> outbox[(Outbox)]
    outbox --> sync[Sync]
    sync -- downloaded rows --> database
  end
  subgraph supabase [Your Supabase project]
    auth[Auth]
    functions[SQL functions] <--> postgres[(Postgres<br/>schema gym + RLS)]
  end
  screens -- sign in once --> auth
  sync <-- push and pull --> functions
```

- **Push** sends the pending changes in one batch, all or nothing. Sending it twice does not duplicate anything.
- **Pull** asks only for the rows that changed since the last download.
- **Timers** save timestamps, never a counter, so they stay correct after closing the app.

The code follows [Feature-Sliced Design](https://feature-sliced.design/). Each layer uses only the ones below it, and Steiger checks it:

```text
prime-flow-gym/
├── app/                  Expo Router routes, only re-exports
├── src/
│   ├── _app/             Root layout, database migrations and synced tables
│   ├── _pages/           One folder per page of the app
│   ├── features/         Finish a workout, rest timer, stopwatch
│   ├── entities/         Routine, exercise, workout
│   └── shared/           Auth, database, sync, network, UI
├── supabase/migrations/  SQL of the backend, in order
├── __tests__/            Tests, mostly through the real screens
├── test-support/         Simulated services for the tests
├── scripts/              APK build and the bot of the repository
├── assets/               Logo and icons
└── docs/                 Requirements and images
```

The decisions and their reasons are in [`CLAUDE.md`](CLAUDE.md).

## Quick start

### Prerequisites

| You need                                  | Version                                                |
| ----------------------------------------- | ------------------------------------------------------ |
| [Node.js](https://nodejs.org/)            | 24.3 or later, within 24                               |
| [pnpm](https://pnpm.io/installation)      | 12.11.2 or later, within 12. npm and yarn are rejected |
| JDK                                       | 17                                                     |
| Android SDK                               | Platform 37.0, with `ANDROID_HOME` set                 |
| Android phone or emulator                 | Android 7 or later                                     |
| [Supabase](https://supabase.com/) project | Your own                                               |

Expo explains how to install the JDK, the Android SDK and an emulator in [its Android guide](https://docs.expo.dev/workflow/android-studio-emulator/).

### Installation

**1. Clone the repository and install the dependencies**

```bash
git clone https://github.com/bryandms/prime-flow-gym.git
cd prime-flow-gym
pnpm install
```

**2. Prepare Supabase**

Follow [Your own Supabase project](#your-own-supabase-project). You need it to sign in, but not to run the tests.

**3. Create your `.env`**

```bash
cp .env.example .env
```

Replace both values with [the ones of your project](#environment-variables).

**4. Build and open the app**

With an emulator running, or a phone connected with USB debugging:

```bash
pnpm expo run:android
```

It generates the `android/` folder, builds a debug version, installs it and starts the development server. The first build can take several minutes. Use this build instead of Expo Go, because the fonts and the notification icon are added to the native project.

**5. Sign in**

Use the account that you created in Supabase.

The next times, run `pnpm start` and open PrimeFlow Gym on the device. On a phone connected by USB, first run `adb reverse tcp:8081 tcp:8081`, so the app can reach the server. Build again only when a native dependency or `app.json` changes.

<details>
<summary><strong>Common problems</strong></summary>

| Problem                             | Solution                                                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_… is missing`          | Add that value to `.env` and reload the app.                                                                              |
| The app still uses the old values   | Reload it completely. If that is not enough, run `pnpm start --clear`.                                                    |
| `EBADDEVENGINES` or an engine error | Check the versions of Node.js and pnpm, and do not use npm.                                                               |
| Signing in always fails             | Check both values, and that the user is confirmed in Supabase.                                                            |
| You can sign in, but nothing syncs  | Check that `gym` is in **Exposed schemas** and that every migration was run.                                              |
| Android refuses to install the app  | A version signed with another key is installed. Sync it, then uninstall it: uninstalling deletes its data from the phone. |

</details>

## Your own Supabase project

The app never uses someone else's project: without your values it does not start.

1. **Create a project** in the [Supabase dashboard](https://supabase.com/dashboard).
2. **Run the migrations.** In the **SQL Editor**, run each file of [`supabase/migrations/`](supabase/migrations) once, in the order of its name. They create the `gym` schema with its tables, permissions, policies and functions.
3. **Expose the schema.** In the [Data API settings](https://supabase.com/dashboard/project/_/integrations/data_api/settings), add `gym` to **Exposed schemas**. Do not run the general `GRANT ALL` of the Supabase guide: the migrations already give the minimum permissions.
4. **Close the sign-ups.** In the [Auth settings](https://supabase.com/dashboard/project/_/auth/providers), turn off **Allow new users to sign up**.
5. **Create your user.** In [**Authentication > Users**](https://supabase.com/dashboard/project/_/auth/users), choose **Add user** and **Create new user**, with an email and a password. Keep **Auto confirm user** on.

> [!TIP]
> If you prefer the Supabase CLI, see [how to deploy migrations](https://supabase.com/docs/guides/deployment/database-migrations). Choose one way and keep it: the CLI does not know about the files that you ran by hand.

The test suite runs these migrations in order on [PGlite](https://pglite.dev/), a Postgres that runs inside Node.js. It does not test a hosted Supabase project.

## Environment variables

Both are required. Expo reads them from `.env`, which git ignores.

| Variable                               | What it is                      | Example                                |
| -------------------------------------- | ------------------------------- | -------------------------------------- |
| `EXPO_PUBLIC_SUPABASE_URL`             | URL of your project             | `https://your-project-ref.supabase.co` |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key of your project | `sb_publishable_your-key`              |

Find them in the **Connect** dialog of your project, or the key in [**Settings > API Keys**](https://supabase.com/dashboard/project/_/settings/api-keys/).

> [!WARNING]
> Every `EXPO_PUBLIC_` value ships inside the app, where anyone can read it. The publishable key is made for that, and row level security protects the data. **Never use the secret or `service_role` key.**

If a value is missing, the app stops when it opens and `pnpm apk` stops before building. Both say which one. The tests use made-up values and need no `.env`.

## Commands

| Command                 | What it does                                                  |
| ----------------------- | ------------------------------------------------------------- |
| `pnpm start`            | Starts the development server                                 |
| `pnpm expo run:android` | Builds the debug app, installs it and starts the server       |
| `pnpm check`            | Runs all the checks below except `format`. It is what CI runs |
| `pnpm typecheck`        | Checks the types                                              |
| `pnpm lint`             | Runs ESLint, without allowing warnings                        |
| `pnpm format:check`     | Checks the format with Prettier                               |
| `pnpm format`           | Formats the files                                             |
| `pnpm architecture`     | Checks the layers with Steiger                                |
| `pnpm test`             | Runs the tests                                                |
| `pnpm apk`              | Checks the version and Supabase, and builds the signed APK    |

To run one test file: `pnpm test __tests__/sign-in.test.tsx`.

## Build a signed APK

`pnpm apk` builds a release APK that works without the development server, for 64-bit ARM phones (`arm64-v8a`). It has only been used on macOS. It needs internet, your `.env`, `ANDROID_HOME`, and a signing key that stays outside the repository.

<details>
<summary><strong>Create the signing key (only once)</strong></summary>

```bash
mkdir -p ~/.config/prime-flow
keytool -genkeypair -keystore ~/.config/prime-flow/release.p12 -storetype PKCS12 \
  -alias my-key -keyalg RSA -keysize 2048 -validity 10000
```

`keytool` comes with the JDK and asks for a password. Then create `~/.config/prime-flow/signing.properties`:

```properties
storeFile=release.p12
password=your-password
keyAlias=my-key
```

`storeFile` is relative to that folder, and the same password opens the file and the key. To let only your user read them:

```bash
chmod 700 ~/.config/prime-flow
chmod 600 ~/.config/prime-flow/*
```

Keep a copy of the key and its password in a safe place. Without them you cannot update an installed app: you would have to uninstall it first.

</details>

```bash
pnpm apk
adb install -r prime-flow-gym-VERSION.apk
```

It prints the path of the APK, which has the version in its name. Before compiling, it stops if:

- `CHANGELOG.md` has no section for the version of [`app.json`](app.json), the only place where the version is written. The number that Android compares is calculated from it.
- Your Supabase project lacks a function that the app calls, because a migration was not run. It says which one. It also stops if it cannot check it, for example without internet. The check only reads.

Then the script generates `android/` again, compiles the app and checks that it is not signed with the debug key. The app is distributed as an APK; it is not on Google Play.

## Fork and customize

**1. Fork** the repository on GitHub, then clone your fork and connect it to this one:

```bash
git clone https://github.com/YOUR-USERNAME/prime-flow-gym.git
cd prime-flow-gym
git remote add upstream https://github.com/bryandms/prime-flow-gym.git
```

**2. Make it yours**

| What                                                                       | Where                                                                              |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Supabase project                                                           | `.env`                                                                             |
| Name and identifiers (`android.package`, `ios.bundleIdentifier`, `scheme`) | [`app.json`](app.json)                                                             |
| Colours, fonts, sizes and spacing                                          | [`src/shared/ui/theme.ts`](src/shared/ui/theme.ts)                                 |
| Logo and icons                                                             | [`assets/`](assets)                                                                |
| Link to the changes of each version                                        | [`src/_pages/routines/ui/app-version.tsx`](src/_pages/routines/ui/app-version.tsx) |

Change `android.package` if you want your version and the original on the same phone.

**3. Keep it up to date**

```bash
git fetch upstream
git switch main
git merge upstream/main
git push origin main
```

After an update, [`CHANGELOG.md`](CHANGELOG.md) says which new files of `supabase/migrations/` to run in your project before you install the new version.

Git ignores `.env` and the usual files of signing keys. Check `git status` before each commit anyway.

## Contributing

- **Found a bug?** [Open an issue](https://github.com/bryandms/prime-flow-gym/issues) with the steps, what you expected, what happened, and your phone and Android version. Leave out personal data and keys.
- **Have an idea?** Open an issue before writing code. This is a personal app, so not every idea fits.

To send a change:

1. Create a branch: `git switch -c fix/short-name`.
2. Make a small change that works from the screen to the database, with its tests.
3. Run `pnpm check`. CI runs the same.
4. Commit with [Conventional Commits](https://www.conventionalcommits.org/), such as `fix: keep the order after an undo`. A hook checks the message.
5. Push the branch to your fork and open a pull request to `main`. Say what changes and how you tested it, with `Closes #N` if it has an issue.

Code, issues and pull requests are in English, and the texts of the interface in Spanish.

<details>
<summary><strong>Built with Claude Code</strong></summary>

Much of this project is built with [Claude Code](https://claude.com/claude-code). [`CLAUDE.md`](CLAUDE.md) has the rules that it follows, which are also the conventions and the architecture for people. [`.claude/skills/deliver/`](.claude/skills/deliver) describes how agents build and review a story before the maintainer approves it. You do not need Claude Code to contribute.

`scripts/as-bot.mjs` is only for the maintainer: it runs git and the GitHub CLI as the bot of this repository.

</details>

## Roadmap

Without dates:

- [ ] Progress charts
- [ ] The other PrimeFlow apps: Nutrition, Sleep and Water

Gym is the first app of PrimeFlow, a family of independent wellbeing apps. Each one will have its own repository.

Not planned: video uploads, a light theme, sign-up and a Play Store release.

## License and credits

[MIT](LICENSE) © 2027 Bryan Morales

- [Barlow](https://github.com/jpt/barlow), by The Barlow Project Authors: [SIL Open Font License 1.1](https://openfontlicense.org/)
- [Lucide](https://lucide.dev/) icons, by Lucide Icons and Contributors: [ISC License](https://lucide.dev/license)
- [Expo](https://expo.dev/), [React Native](https://reactnative.dev/) and [Supabase](https://supabase.com/)
