# PrimeFlow Gym: requirements

What the app must do, from the original brief of 2026-12-28 plus the decisions made since. Architecture and working rules live in [`CLAUDE.md`](../CLAUDE.md). Stories live in GitHub issues.

Approved mockups (private): https://claude.ai/artifact/AWx4ykwoCfijZDCfHJxTiz

## Vision

PrimeFlow is a family of independent wellbeing apps: Gym, Nutrition, Sleep and Water. Only Gym is being built. It lets its single user manage routines, log workouts and review their history, even without internet.

## 1. Access

- Sign in with email and password. Required once; after that the app works offline.
- The password can be shown or hidden.
- No sign-up and no password recovery screen: the account is managed by hand in Supabase.
- Signing in on another device with the same account recovers the data.
- "Cerrar sesión", in the header of "Tus rutinas", asks for confirmation, deletes all the data from the phone and returns to the sign-in screen. Signing in again recovers it. It also works without internet, and the other devices stay signed in.
- Changes waiting to sync are uploaded before signing out. If they cannot be uploaded, the app warns that they will be lost, and the user decides. Without internet, it warns at once.
- During a workout it is not possible to sign out: it has to be finished or discarded first, because it is only on that phone.
- When the session expires by itself, or Supabase refuses it while signing out, the data stays on the phone. If some changes are not synced, the sign-in screen says so, with a discreet fixed text, until the user signs in. It never deletes them.

## 2. Routines

- Create, edit, delete and list routines.
- Mark a routine as available or not available.
- Routines are not tied to weekdays. The user freely picks any available routine, and can repeat it in the same week.

## 3. Exercises

Each exercise has: name, optional instructions, optional demo video (a link), type, number of sets, configuration per set, rest time, and optional notes.

An exercise can belong to several routines with a different configuration in each.

- "Agregar ejercicio" always opens the list of saved exercises, in alphabetical order and with their type. It can be searched ignoring accents and case, and a new exercise is created from there.
- The list shows every saved exercise, also those removed from all routines. Those already in the routine say so and cannot be chosen.
- While the first download runs or after it fails, the list says so, and the exercises already on the phone stay visible. It says that there are none only when everything was recovered.
- If the chosen exercise arrives in the same routine from another device while its sets are being written, the screen says that it is already there, and what was written is discarded. If two devices add it without internet, the routine shows it twice, and one has to be removed by hand.
- A reused exercise starts with one empty set and without rest, like a new one. Its sets and rest belong only to that routine.
- The exercises of a routine can be reordered by dragging the handle on their left, or with the actions "Subir" and "Bajar" of TalkBack. A single exercise has no handle. The order is saved when dropping it, without "Guardar rutina". If that fails, the previous order returns with a message.
- The list does not scroll by itself during a drag, so in a long routine a long move takes two.
- A new workout uses the new order. The one in progress and the history do not change.
- The results of an exercise are shared: the last time is shown in every routine that has it.

**Technique:** the instructions, the video and the notes. They belong to the exercise, so they are the same in every routine.

- They are written when creating the exercise, or later in "Técnica y video", from any routine that has it. The name and the type cannot be changed.
- The instructions and the link have 2,000 characters at most, and the notes 500. The link must start with `https://` or `http://`.
- They are not shown in the history.

Types and what each set configures:

- **Reps:** expected reps, with optional weight in kg or lb.
- **Time:** expected duration, one or more sets, with optional weight.
- **Cardio:** a single set with a duration, without weight.

The type is chosen when creating the exercise and never changes after saving it. Changing it before saving starts the sets again.

Durations are required, except when planning a set to failure, and always shown as minutes and seconds (`min:s`), from 0:01 to 9:59:59. The user writes only digits: `130` is 1:30. `90` becomes 1:30 when leaving the field.

**To failure** is marked per set, for reps or time, never for cardio, and the result reached is recorded.

- A set to failure is planned without reps or time. Its weight stays optional. Removing the mark asks for them again.
- "Agregar serie" copies the mark of the last set, and "Igualar todas" the one of the first.
- It is shown as "Al fallo × 30 kg", or "Al fallo" without weight, until it is done.
- The mark cannot be changed during a workout or in the history.

- Sets are configured individually. Example: 12 reps × 20 kg, 10 reps × 25 kg, to failure × 25 kg.
- All sets can also be given the same values.
- Each set keeps the unit its weight was written in. The unit selector applies to every set, without converting the numbers. When the sets have different units, each weight shows its own and the selector has none selected.
- The screen shows only the fields that apply to the exercise type.

## 4. Workout

- Start by picking an available routine.
- See all its exercises with their status, and do them **in any order**. An exercise can be left unfinished and resumed later.
- See instructions, notes, video, planned sets and overall progress.
- "Técnica" shows the instructions and the notes, also offline, and "Video" opens the link in another app, which needs internet. Each button is there only if the exercise has it, also when it is done or skipped, but not on the stopwatch screen. Neither loses what was written in the set.
- The workout keeps the technique of when it started. A later change is seen in the next one.
- Log each set by type: weight used and reps done, or duration done. For sets to failure, the reps or duration reached: the field starts empty, because a value already there could be saved by mistake, and the set cannot be logged by hand without it. One marked as not done keeps its values in the fields until the user leaves the exercise.
- "Unidad de peso" chooses kg or lb for the pending sets of the exercise, without converting the number. It is not shown in cardio or in a set already done, which keeps its unit: to change it, mark the set as not done and choose again. The choice is kept after leaving the exercise or closing the app, and the routine does not change.
- A planned weight is only shown in its own unit. With the other one chosen, its field is empty until the user writes, and the planned weight returns when going back to its unit. What the user wrote stays, even if it is the same number. An empty weight is saved as no weight.
- An exercise without any weight in the routine opens with the unit of the last weight logged for it in a finished workout. Without one, with the unit of the routine.
- Mark sets and exercises as completed.
- Edit or delete a logged set, and add extra sets, except to cardio. An extra set after one to failure is to failure too. Deleting a logged set leaves it pending. Only extra sets can be removed, and only when they are not done.
- Finish the workout even with pending exercises.
- Discard a workout in progress, for example one started by mistake.
- Only one workout can be in progress. It must be finished or discarded before starting another.
- Logging a set takes few steps: planned values come prefilled, and what was done last time is shown as a guide. Weight buttons move in steps of 2.5, and time buttons in steps of 5 s, or 1 min for cardio.

## 5. Rest timer

- Each exercise of a routine may have a rest time, from 0:15 to 10:00 in steps of 15 s. Without one, there is no rest.
- Rest starts automatically when a set is completed, also the last one of an exercise, but not the last pending one of the workout. Correcting a set neither starts nor restarts it.
- Completing another set replaces the rest with the one of its exercise, or ends it if that exercise has none. Removing the last pending set of the workout, or skipping its exercise, ends it too.
- During rest: add or remove 15 s, restart or skip. These changes are temporary and never modify the routine.
- At 0:00 the screen says that the rest ended, until the user continues or completes another set.
- At 0:00 the phone sounds once, also without internet, with the app closed or with the phone locked. It is the default notification sound, so it respects silent mode and Do Not Disturb. Outside the app a notification appears too, with the name of the exercise, until the user continues or completes another set. With the app open there is only the sound.
- Removing time until 0:00 does not sound, because the user ends the rest by hand.
- The permission for notifications is asked for when the first stopwatch or rest starts, and again at the next one only if the question was left without an answer. Without it, both work the same without sound, and no message is shown. It can be allowed later in the Android settings.
- It stays correct in the background, after reopening the app, and when switching to another exercise.

## 6. Exercise stopwatch

- For the sets of time and cardio exercises. They can also be logged by hand, without it.
- Counts down from the time in the field when starting, which does not change what was planned.
- A timed set to failure has no target, so it counts up from 0:00, without asking for a time. The time reached is saved when the user finishes it. Left running, at 9:59:59 it sounds and the set is saved by itself, like at 0:00 in the others. Before that, the stopwatch does not sound.
- At 0:00 the set is completed by itself with that time and its weight, and its rest starts. It can be corrected later.
- It can be paused, resumed and finished early. Then only the time done is saved, without the pauses, and at least one second.
- Starting it ends the rest that was running.
- Only one at a time, running or paused. Meanwhile, the sets of other exercises can be logged by hand, with their rest. At 0:00 the rest of the set of the stopwatch replaces it.
- It stays correct in the background, with the phone locked, after reopening the app and in other exercises. The list and the other exercises show it, with a button to open it.
- If it ends with the app closed, the set is saved on returning with the real time of its end, and its rest counts from then.
- At 0:00 the phone sounds once, like at the end of the rest, also without internet or with the app closed. Outside the app there is a notification with the name of the exercise, until the user returns.
- Finishing the workout saves the time done. Discarding it saves nothing.
- One started by mistake is finished, and its set marked as not done.

## 7. Incidents

- An exercise of a workout in progress can be skipped with a reason: machine out of service, equipment busy, exercise not done, or other. None is selected at first, and one is required.
- Notes are optional, with 500 characters at most.
- It stays in the workout, recorded as skipped with its reason.
- One with some sets done can be skipped too. It keeps them, but counts as skipped, not as completed. One with every set done cannot, nor one with the stopwatch active, which has to be finished first.
- Its sets are no longer pending: finishing the workout does not ask about them, and they do not start a rest.
- Opening it shows its sets, the reason, the notes and "Retomar ejercicio", which deletes the reason and lets the user log its sets again.
- In the history its sets can be corrected, but it stays skipped. The reason and the notes cannot be changed.

## 8. Summary

When a workout finishes, show: routine, total duration, exercises completed, exercises skipped, exercises not completed and sets done.

## 9. History

- List past workouts with their date, routine, sets done, and exercises skipped and not completed.
- Detail: exercises, sets, weights, reps, durations, skipped exercises with reasons, and total duration. Sets to failure say so: "fallo: 9 × 30 kg". As the last time of an exercise, "9 reps × 30 kg, al fallo".
- A skipped exercise says its reason, with the notes below: "Omitido: máquina fuera de servicio". If it has sets done, they go first.
- Finished workouts can be deleted, or corrected to fix mistakes: the reps or time and the weight of each set, or whether it was done. The unit cannot be changed: a set left undone has the one chosen during the workout, or the one of its planned weight if it has one. This never changes the routine.
- Later changes to a routine never alter past workouts.

## 10. Offline and sync

- Every action works without internet and is saved on the device immediately.
- Pending changes sync when the connection returns, without duplicates.
- Changes made on another device appear when opening the app, when returning to it and when the connection returns, also on the screen that is open, without losing what the user is writing.
- If the same thing changed on two devices, the newest change wins, and a deletion always wins. A set wins whole: its reps or time, or its mark of to failure, its weight and its unit. The technique of an exercise wins whole too: instructions, video and notes. So do its place in a routine and its rest time together. If both devices reorder the same routine, the order can be mixed.
- If the clock of a phone is ahead, its edits count from when they were really made, also those made without internet, so they never replace a later one from another device. That phone shows the later one in its next sync. This needs the clock to be at least one minute ahead, and not to change between the edit and the upload. With two phones ahead, two edits of the same thing made less than a minute apart can be resolved the wrong way round.
- If the open routine, exercise or past workout was deleted on another device, the screen says so.
- Workouts sync when finished. A workout in progress exists only on its device.

## 11. Experience

- Made to be used while training: clean, readable, large controls, few steps, clear states for exercises and sets.
- Adapts to different screen sizes. Has loading, empty and error states. Reading from the local database shows no loading state: it is so fast that it would only flicker.
- Dark theme only in v1, graphite with an orange accent. Progress is drawn as plates on a bar.
- The logo is a white dumbbell with orange plates, on graphite. It is on the app icon, the splash screen, the notifications and the sign-in screen.
- UI in Spanish.
- The same situation always gives feedback in the same way. A message stays while the user has something to do; it may leave on its own only when it just informs. When the result is already visible, no message is shown.

| Situation                                                     | Pattern                                            | Goes away                       |
| ------------------------------------------------------------- | -------------------------------------------------- | ------------------------------- |
| Invalid field                                                 | Message under the field                            | When corrected                  |
| An action on the screen failed, such as saving                | Message above its button                           | On retry                        |
| The screen could not load                                     | Message in place of the content, with "Reintentar" | When loaded                     |
| What was open was deleted on another device                   | Message in place of the content                    | When going back                 |
| An action finished without a visible result, or can be undone | Snackbar                                           | On its own, after a few seconds |
| Destructive action that cannot be undone                      | Confirmation dialog                                | When decided                    |
| Offline, or changes waiting to sync                           | Discreet fixed text                                | When solved                     |

## 12. Quality

- Strict TypeScript, Zod validation and Steiger.
- Unit tests for business logic, integration tests for persistence and sync, and tests of the main workout flows.
- No simulated main features.

## 13. Versions

- The end of "Tus rutinas" shows the version of the app, such as "Versión 1.2.0", in every state of the screen and without internet.
- Pressing it opens the changes of that version on GitHub, in `CHANGELOG.md`, which is in English. If it cannot be opened, a message says so.
- Each APK has its version in the name of the file. It is not built if the changelog lacks that version, or if Supabase lacks a function that the app needs.
- The APK is not published: it has the Supabase project of Bryan, so nobody else could sign in.
- The app does not tell about new versions and does not update by itself.

## Out of scope for v1

Progress charts, video uploads, light theme, sign-up, Play Store release, and the other PrimeFlow apps.
