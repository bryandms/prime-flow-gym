# Changelog

What changes in each version of PrimeFlow Gym, the newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

- **Your version** is at the end of "Tus rutinas". Press it to open its section here.
- **The number** has three parts, such as 1.2.3. The first one changes with a big change in how the app is used, the second one with something new, and the third one with only fixes.
- **Before updating** says which files of [`supabase/migrations/`](supabase/migrations) to run in your Supabase project before you install that version, in the order of their names and only once each. A version without that part needs none.

## 1.1.0

2027-01-02

### Added

- **Unit during the workout:** choose kg or lb when logging a set, to write the weight that the machine shows. It applies to the pending sets of that exercise, without converting the number, and the routine does not change.
- **Unit of the last time:** an exercise without weight in the routine opens with the unit of the last weight logged for it.

## 1.0.0

2027-01-01

The first version.

### Before updating

Run every file of [`supabase/migrations/`](supabase/migrations) that your project does not have yet. A new project needs all of them: see [Your own Supabase project](README.md#your-own-supabase-project).

### Added

- **Access:** sign in once with email and password. Signing out uploads what is pending, and warns before losing anything.
- **Routines:** create, edit and delete them, order their exercises, or mark them as not available.
- **Exercises:** by reps, by time or cardio, with their own target, weight and unit in each set, sets to failure, rest time, instructions, notes and a link to a video. They can be reused across routines.
- **Workout:** do the exercises in any order, with the planned values and the ones of the last time. Correct a set, add one, or skip an exercise with its reason.
- **Timers:** a rest that starts by itself and a stopwatch for timed sets. Both sound at the end, also with the app closed.
- **Summary and history:** the result of each workout, which can be corrected or deleted later. Changes to a routine never alter it.
- **Offline and sync:** everything is saved on the phone first, and syncs with your other devices when there is internet.
- **Version:** the app shows its version, with a link to its changes.
