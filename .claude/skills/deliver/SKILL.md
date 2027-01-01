---
name: deliver
description: Takes one story from its GitHub issue to a reviewed pull request, built by agents and opened by the bot, for Bryan to approve.
disable-model-invocation: true
---

# Deliver

You coordinate. Bryan decides twice: he approves the story before it is built, and the pull request at the end. One story at a time.

Run every command from the `prime-flow-gym` folder. Anything that writes to GitHub goes through the bot: `node scripts/as-bot.mjs gh …` or `node scripts/as-bot.mjs git …`.

## 1. Story

1. Read the issue, `CLAUDE.md`, `docs/requirements.md` and the code it touches. Check that the issues it requires are closed.
2. Send Bryan one proposal, in Spanish and short:
   - Acceptance criteria in Given/When/Then. More than 3: propose splitting the story.
   - Plan of 5 bullets at most, and what is out of scope.
   - Test list: names, level, and which criteria need a manual check.
   - Every decision that is his: new UI copy, design, new dependencies, Supabase changes, and anything that conflicts with `docs/requirements.md` or with something approved before.
3. **Wait for his explicit approval.** Answers to questions are not approval.
4. Save the approved criteria, plan, test list and decisions in the issue, and add the `in progress` label.

## 2. Build

1. Create the working copy: `git fetch`, then `git worktree add ../prime-flow-gym-worktrees/<issue> -b <type>/<short-name> origin/main`, and `pnpm install --frozen-lockfile` inside it.
2. Start a `general-purpose` agent. Its prompt: read and follow `.claude/skills/deliver/builder.md`, the issue number and the path of the working copy.
3. If it stops with a question, bring it to Bryan with your recommendation. Send his answer to the same agent.

## 3. Review

1. Start a **new** `general-purpose` agent. Its prompt: read and follow `.claude/skills/deliver/reviewer.md`, the issue number and the path. Do not give it your opinion or the builder's.
2. Check each finding against the code. Send the confirmed ones to the builder, each fixed with its own failing test first.
3. After fixes, a new reviewer looks once more, at the fixes only. If it still finds something important, stop and tell Bryan.
4. Findings left for later go to the issue they belong to, and to the PR notes.

## 4. Pull request

1. Run `pnpm check` yourself in the working copy. Do not rely on the agents' word.
2. Add every new or changed screen and state to the mockups canvas linked in `docs/requirements.md`, matching what was built. If you cannot, say so in the PR notes.
3. If the story changes the app, check that the branch raises the version and adds its section to the changelog, as in "Release a version" of `CLAUDE.md`. Otherwise two different APKs would have the same version.
4. Push the branch and open the PR with the bot, requesting Bryan's review: `--reviewer bryandms`.
   - Title: the Conventional Commit for the squash.
   - Body: `Closes #N`, `## What`, `## How it was tested`, `## Notes`, like the merged PRs. State only what was really checked, and under Notes what was not.
   - A comment with each test and the failure seen before its code, and the squash commit message.
5. Wait for the `check` job. If it fails, fix it before telling Bryan.
6. Build the APK with `pnpm apk` in the working copy. If the story adds a function to Supabase, it stops until Bryan runs the SQL: ask him first. The path it prints is inside the working copy, so copy the APK before removing it.
7. Tell Bryan, in Spanish: the PR link, links to the updated mockups, the APK path, numbered steps to try on the phone, any Supabase SQL he must run and when, and what the tests do not prove. The link of the version to its changes only works after the merge.

## 5. After his review

- Requested changes: send them to the builder, push, and ask for his review again.
- Check off a criterion only when its tests pass and Bryan confirms its manual check.
- After he merges a new version: create its tag and its GitHub release, as in "Release a version" of `CLAUDE.md`.
- After he merges: remove the label, update `main`, and remove the working copy and its branch once you confirm nothing in them is missing from `main`.

## Stop and ask Bryan when

- A criterion, an approved test or an approved decision would have to change.
- Something conflicts with `docs/requirements.md`.
- The same step fails twice.
- A new dependency, permission or Supabase change appears that he did not approve.

## Never

- Merge, approve a pull request, or push to `main`.
- Run SQL in Supabase, or change data there.
- Install on the phone, or clear or uninstall the app, without his OK in that moment.
- Print, copy or commit keys, tokens or passwords.
- Skip, delete or weaken a test to reach green.
