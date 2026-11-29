# Backstage roster: add, rename and remove players mid-party

**Why:** the player list was fixed at deploy time (`party.config.ts`). At a real party people turn up late, names get typos, and someone leaves. The host should manage this from Backstage, with no redeploy.

## Decided with the user
- Backstage → Scores gets a **Players** section, for the host or the admin password only.
- **Add:** a new name shows up on the join screen straight away and starts at 0.
- **Rename:** points, answers, selfie and asleep state carry over to the new name.
- **Remove:** the person leaves the join screen, the scoreboard and every turn rotation. Their data is kept, so re-adding the same name brings their points back.
- `party.config.ts` `friends` stays the starting list. A fresh deploy needs no setup.
- The groom and the host are fixed in config and can't be removed or renamed here.
- The asleep switch stays as it is, for someone who's still around but not playing.
- The "X of 7 have joined" text uses the real count. TV screens are checked with 12 players.

## Approaches considered
1. **Roster in the game's control record (chosen).** `control.roster` holds the friend list, `null` until first edited, and falls back to config. Every server rule already receives control, so the list travels with each state read at no extra cost.
2. **A separate Redis key.** Cleaner separation, but it's one more read on every poll and threads a new argument through every rule.
3. **Display-name aliases over stable ids.** Rename becomes trivial, but every screen that prints a name would need changing. Too big for the gain.

## How it works (builder's calls)
- `friendsOf(c)` / `everyoneOf(c)` replace the old `PLAYERS` / `EVERYONE` constants everywhere at runtime. `DEFAULT_FRIENDS` (from config) only seeds the list and the tests.
- **Reset keeps the roster,** like it keeps the questions.
- **Rename** rewrites:
  - keys ending in `:<old>`: `a1`–`a5`, `v3`, `adj`, `away`, `l3`, `w3`;
  - name fields inside values: Feud bonus guesses' `name`, Mind Meld `giver`, Den `den`;
  - the player record (selfie, colour);
  - `sitOut` and test-mode bots.

  The renamed person's phone is signed out, and they tap their new name to rejoin.
- **Limits:** names are 1–16 characters, unique ignoring case, and can't match the groom. The list holds at most 16 friends.
- **Removing a round setter** clears them as that round's sitter-out.
