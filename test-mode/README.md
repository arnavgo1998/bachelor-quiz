# Test mode (rehearsal bots)

Everything for test mode lives in this folder, apart from a few one-line hooks marked `TEST-MODE` in:

- `lib/types.ts`, `lib/view.ts`: the `testMode` / `bots` fields
- `lib/actions.ts`: one line that hands test actions to `runTestAction`
- `app/tv/page.tsx`: the bot heartbeat and the TEST MODE badge
- `app/backstage/page.tsx`: the Test tab
- `app/api/bots/route.ts`: re-exports `route.ts` from here

## Remove it

```bash
npm run remove-test-mode   # deletes this folder, app/api/bots, and every TEST-MODE line
npm run build              # confirm it still builds
git commit -am "Remove test mode" && git push
```

Before removing, press **End test & reset** in Backstage → Test so no bot players are left in the database.
