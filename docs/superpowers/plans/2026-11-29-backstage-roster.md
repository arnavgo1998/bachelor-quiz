# Backstage Roster Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the host add, rename and remove players from Backstage mid-party, with no redeploy.

**Architecture:** The friend list moves from a compile-time constant into `control.roster`. It is `null` until first edited and falls back to `party.config.ts`. Every rule reads it through `friendsOf(c)` / `everyoneOf(c)`. Rename is a pure data migration over the game state, written back in one go.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, vitest, Upstash Redis (in-memory locally).

**Spec:** `docs/superpowers/specs/2026-11-29-backstage-roster-design.md`

## Global Constraints
- **Names:** 1–16 characters after trimming; unique ignoring case across friends and the groom.
- **Size:** at most 16 friends; at least 2.
- **Fixed people:** the groom (`GROOM`) and the host (`PARTY.host`) can't be removed or renamed.
- **Who can edit:** the host's crew link or the admin password (`id.isSuper || id.crew === PARTY.host`).
- **Reset** keeps the roster.
- **Removed people's data stays** in Redis. Re-adding the same name restores their points.

## Review Focus
1. **A removed player's phone still has a valid cookie.** Their taps must fail with "You're not in the game", and their screen shows the join page. (Task 2 test.)
2. **Renaming someone in the middle of a Mind Meld or Den turn.** The turn's `giver`/`den` follows the rename. (Task 1 test.)
3. **Removing the person who is currently den or clue giver.** Auto reveal must not wait forever, because `everyoneIn` only counts roster members. (Task 1 test.)
4. **Adding a name that differs only in case** ("arjun" when "Arjun" exists) is rejected. (Task 1 test.)
5. **12 players on the TV:** the lobby card, the scoreboard, the KBC face row and the feud strip don't overflow 1280×720. (Task 4 screenshots.)

---

### Task 1: Roster core and rename migration

**Files:**
- Create: `lib/roster.ts`
- Modify: `lib/types.ts`: replace the `PLAYERS`/`EVERYONE` exports with `DEFAULT_FRIENDS`; add `roster?: string[] | null` to `Control`
- Test: `lib/logic.test.ts`

**Interfaces (produces):**
- `friendsOf(c: Control): string[]`
- `everyoneOf(c: Control): string[]`
- `validateNewName(c: Control, name: string, except?: string): string`: returns the trimmed name or throws `Error` with copy for the user
- `renameInState(s: GameState, from: string, to: string): { data: Record<string, unknown>; players: Record<string, Player>; control: Control }`
- `removeFromControl(c: Control, name: string): Control`: drops the name from the roster and clears any `sitOut` entry naming them

- [ ] **Step 1: Write failing tests:**
  - `friendsOf` falls back to `DEFAULT_FRIENDS` when `roster` is null.
  - `validateNewName` rejects `''`, 17 characters, `GROOM`, a different-case duplicate, and a 17th friend.
  - `renameInState` moves `a2:0:Kabir`, `adj:Kabir`, `away:Kabir`, a `bg1` value `{name:'Kabir'}`, `t5` `{giver:'Kabir'}`, `t6` `{den:'Kabir'}`, `players.Kabir` and `sitOut[3]='Kabir'` to the new name, and leaves `a2:0:Kabira` untouched.
  - `everyoneIn` for round 5 ignores a removed non-giver.
- [ ] **Step 2:** Run `npx vitest run`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement `lib/roster.ts`, then make `npx tsc --noEmit` pass.**
  - Replace every runtime use of `PLAYERS` with `friendsOf(c)` and `EVERYONE` with `everyoneOf(c)`, in `lib/logic.ts`, `lib/auto.ts`, `lib/r5.ts`, `lib/r6.ts` and `lib/view.ts`.
  - Functions that only took `q` now take `s` or `c`.
  - Rename match rule: a key matches when its last `:`-segment equals `from`. Values match only on the fields `name`, `giver` and `den`.
- [ ] **Step 4:** Run `npx vitest run`. Expected: all tests PASS.
- [ ] **Step 5:** Commit: "Roster lives in control; friendsOf/everyoneOf; rename migration".

### Task 2: Server actions, auth and reset

**Files:** `lib/actions.ts`, `lib/auth.ts`, `lib/store.ts`, `app/api/login/route.ts`, `app/c/[token]/route.ts`, `test-mode/*.ts`

**Interfaces (consumes):** Task 1.

**Interfaces (produces):** actions `rosterAdd {name}`, `rosterRename {from, to}`, `rosterRemove {name}`.

- [ ] **Step 1: Extend an e2e script** (scratchpad `bq/roster.mjs`) to:
  - add "Zoya", who can log in;
  - rename Kabir to "Kabbu" after Kabir answered round 2, and check the Kabbu row keeps the points;
  - remove Neil, then check his old cookie's `r2Guess` fails and he's off the scoreboard;
  - re-add Neil and check his points return;
  - reset, and check the roster survives.
- [ ] **Step 2:** Run it against `next start`. Expected: FAIL (unknown action).
- [ ] **Step 3: Implement.**
  - Add the three actions with the edit check from Global Constraints.
  - `identify` trusts the signed cookie, and `needPlayer` checks `everyoneOf(c)` membership.
  - Login and crew-link routes use `everyoneOf(await loadControl())`.
  - `resetGame()` carries `roster` into the fresh control.
  - Rename uses one store call that writes `data`, `players` and `control`, then bumps the version.
- [ ] **Step 4:** Run the script, `npx vitest run` and `npx next build`. Expected: ALL GOOD, tests pass, build clean.
- [ ] **Step 5:** Commit: "Backstage roster actions; reset keeps the roster".

### Task 3: Backstage Players UI and client cleanup

**Files:** `components/backstage/show.tsx` (ScoresPanel), `app/page.tsx`, `test-mode/panel.tsx`

- [ ] **Step 1: Add a Players box** in ScoresPanel, shown only to the roster editor.
  - It lists friends, each with Rename (inline field) and Remove.
  - Below the list: an "Add a player" field.
  - The host and groom rows show "fixed".
  - Remove asks "Remove Neil? Their points are kept if you add them back." inline, not via `confirm()`.
- [ ] **Step 2: Remove client-side constants.**
  - The join page and Backstage read names from `view.players`.
  - The lobby line becomes `${joined} of ${view.players.length} have joined`.
- [ ] **Step 3:** Run `npx tsc --noEmit && npx next build`. Expected: clean. Screenshot Backstage → Scores at phone width.
- [ ] **Step 4:** Commit: "Players box in Backstage; names come from the view".

### Task 4: Twelve-player check

- [ ] **Step 1:** Run the screenshot game from `bq/shots.mjs` with 11 friends plus the groom, adding them via `rosterAdd`.
- [ ] **Step 2:** Fix any overflow on the lobby card, scoreboard, KBC face row and feud strip. For example, shrink the scoreboard row height when there are more than 7 rows, or wrap the face rows.
- [ ] **Step 3:** Re-shoot and check by eye. Run `npx vitest run && npx next build`.
- [ ] **Step 4:** Update the README ("Make it yours" and Backstage sections), commit "Fit up to 16 players on the TV", and push.
