# Bachelor Quiz

A party quiz show about the groom: **"Who knows him best?"** One TV, everyone's phones, six rounds, an optional drinking dial.

Built for two real bachelor parties in November 2026, then made generic. Everything specific to one party lives in one config file.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/arnavgo1998/bachelor-quiz&env=ADMIN_PASSWORD,GROOM_PIN&envDescription=Admin%20password%20for%20the%20host%20laptop%2C%20and%20a%20PIN%20only%20the%20groom%20knows&project-name=bachelor-quiz)

![The TV lobby: scan to join](docs/screens/01-lobby.png)

## How it plays

The laptop shows `/tv`, cast to the TV. Everyone scans a QR code and plays on their phone. The host runs the show from their own phone (`/backstage`), so nobody is stuck at the laptop.

| Round | What happens |
|---|---|
| **I · Top 6 Feud** | The groom secretly ranks his top 6 for a prompt ("his top 6 Chinese orders"). Friends guess one each on their turn; the groom judges matches on his phone. Then a fastest-finger bonus for the tiles left, and the groom can award "funny" points. |
| **II · Don't Go Over** | Questions only the groom knows the number to ("how many minutes late was he to his own engagement?"). Closest without going over wins. Decimals and a per-question max are supported. |
| **III · KBC-style ladder** | Ten multiple-choice questions about the couple, getting harder. Everyone climbs at once with their own 50:50 and audience poll, plus one group "Call ___" lifeline. A wrong answer drops you to your last safe level and you keep playing. No knockouts. |
| **IV · When's That (Groom)?** | Old photos of the groom, starting blurred and sharpening with each clue. Guess the year it was taken. |
| **V · Mind Meld** | Endless. A clue giver sees a secret spot on a dial between two opposites ("Red flag ↔ Green flag") and gives one clue. Everyone else drags their phone dial to where they think it is. Groom-only or everyone-takes-turns. |
| **VI · The Den** | Endless. One person is "in the den" and sees nothing. Everyone else sees a secret number from 1 to 100 and a topic ("How spicy: plain dal → ghost pepper") and gives a spoken hint. The den guesses the number. |

| | |
|---|---|
| ![Top 6 Feud](docs/screens/03-feud-board.png) | ![KBC-style ladder](docs/screens/07-kbc-question.png) |
| ![Mind Meld reveal](docs/screens/10-meld-reveal.png) | ![The Den reveal](docs/screens/12-den-reveal.png) |

The TV keeps a running scoreboard across every round played. Rounds can be skipped and played later, and V and VI run until you end them.

**Things that came from playing it live:**
- **Auto pilot:** when everyone awake has answered, it reveals on its own, then moves on 7 seconds after the reveal. In the Feud it starts the fastest-finger bonus once every turn is judged and gives it 30 seconds, with a countdown on the TV and phones. You can hold or switch it off.
- **Selfies any time:** tap your face in the phone's top bar to retake it mid-game. Failed uploads say so.
- **Steadier TV audio:** the music is queued a second ahead, so casting or a busy laptop doesn't make it stutter.
- **Asleep switch:** mark someone as asleep and the game stops waiting for them.
- **Skip the clue giver or den person** if they've wandered off.
- **Drinking dial (Off / Sips / Shots):** the TV calls out who drinks and why. Missing by a mile, falling down the ladder, the groom getting his own answers wrong.

## Make it yours (two files)

1. **`party.config.ts`:**
   - the groom, his partner and the starting list of friends (you can add, rename or remove people later in Backstage)
   - the host
   - who writes rounds III and IV (they sit out that round and get the average)
   - a name for the KBC round
2. **`content/rounds.json`:** the default questions for rounds I and II. You can also edit everything later in Backstage, mid-game included.

Nothing else in the code names a person.

## Deploy (about 10 minutes)

1. Click **Deploy with Vercel** above, or fork this repo and import it on vercel.com.
2. When asked, set two secrets:
   - `ADMIN_PASSWORD`: for the host laptop. Crew get personal links, so they don't need it.
   - `GROOM_PIN`: tell only the groom.
3. In the Vercel project, go to **Storage**, choose **Create Database**, then **Upstash for Redis** (free plan), and connect it. Vercel adds the keys.
4. Redeploy (**Deployments**, then **Redeploy**) so the app picks up the database.

Without the database the app still runs, but it forgets everything when Vercel restarts it. The `/setup` page warns you.

`vercel.json` pins the server functions to Mumbai (`bom1`). Change it to the region nearest your party.

## Backstage (the crew's private screen)

- On the laptop, open `/backstage`, log in with the admin password, open **Crew** and send each person their link. One tap logs them in with Backstage unlocked.
- **Who can do what:**
  - **Host:** runs the show and edits rounds I and II.
  - **Round III and IV setters:** edit their own round and can run the show.
  - **Groom:** can only fix typos in his own live answers.
- **Players (Backstage → Scores):** add someone who turned up late, fix a name, or take someone out, mid-party with no redeploy. Up to 16 friends plus the groom. A renamed person taps their new name to rejoin. Someone removed keeps their points if you add them back with the same name. The groom and host are fixed in `party.config.ts`.
- Questions already shown are locked. Anything after them can be edited mid-game without anyone noticing.
- Round III comes with a **Write them with Claude** brief: paste it into Claude, then paste the reply back.

## On the night

1. On the laptop, open `/tv`, **click once** to turn the sound on, go full screen and cast it.
2. Everyone scans the QR code on the TV. The groom enters his PIN.
3. The host taps **Backstage** on their phone and presses the big button to move through the game.

<!-- TEST-MODE:start -->
## Rehearse with bots

Backstage → **Test** → **Start test**. Bots join, guess, climb the ladder and judge like the groom would, so you can run the whole show alone. **End test & reset** wipes the run and keeps the questions. To remove test mode entirely, run `npm run remove-test-mode`; details are in `test-mode/README.md`.
<!-- TEST-MODE:end -->

## Local dev

```bash
npm install
npm run dev     # http://localhost:3000 · admin password "quizmaster" · groom PIN "1234"
npm test        # scoring and drinking rules
```

No database is needed locally; it runs in memory.

## How it works

- **Stack:** Next.js (App Router) and React on Vercel, with Upstash Redis for state.
- **Updates:** every screen polls `/api/state` about once a second and sends the version it already has. An unchanged poll costs one Redis read, and a phone that was locked catches up on its next poll.
- **Rules:** scores, the ladder, sitting out and drinks are pure functions in `lib/logic.ts` (rounds V and VI live in `lib/r5.ts` and `lib/r6.ts`), tested in `lib/logic.test.ts`.
- **No peeking:** `lib/view.ts` builds a separate view for each role on the server, so no phone ever receives an answer before its reveal.
- **Auto pilot:** `lib/auto.ts`. The TV's own poll acts as the clock, and a Redis once-only lock stops two screens advancing the same question twice.

## License

MIT
