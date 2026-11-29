import { randomBytes } from 'node:crypto';
import { ActionError, runAction } from '@/lib/actions';
import { loadState, savePhoto, setPlayer, throttle } from '@/lib/store';
import { COLOURS, GROOM } from '@/lib/types';
import { everyoneOf } from '@/lib/roster';
import { decideBots, robotFace } from './bots';
import { autoRevealIfReady } from '@/lib/autopilot';

/**
 * One "tick" of the rehearsal bots. The TV (and Backstage) call this every ~1.5s while test mode is on.
 * Does nothing unless test mode is on, so it's harmless if anyone else calls it.
 */
export async function POST() {
  const s = await loadState();
  if (!s.control.testMode) return Response.json({ ok: true, idle: true });
  // At most one tick a second. Kept out of the game data: writing a timestamp there made every screen redraw each tick.
  if (!(await throttle('bots', 1))) return Response.json({ ok: true, skipped: true });

  const done: string[] = [];
  for (const m of decideBots(s).slice(0, 2)) {
    try {
      if (m.type === 'join') {
        const colour = COLOURS[Math.max(0, everyoneOf(s.control).indexOf(m.name)) % COLOURS.length];
        const photo = randomBytes(8).toString('hex');
        await savePhoto(photo, robotFace(m.name, colour));
        await setPlayer({ name: m.name, colour, joinedAt: Date.now(), photo, bot: true });
      } else if ('payload' in m) {
        const fresh = await loadState(); // state may have moved since we decided
        await runAction(fresh, { name: m.name, isGroom: m.name === GROOM, isAdmin: false, isSuper: false, crew: null }, { type: m.type, ...m.payload });
      }
      done.push(`${m.name}:${m.type}`);
    } catch (e) {
      if (!(e instanceof ActionError)) console.error(e);
    }
  }
  // A bot may have sent the last answer: let auto pilot act, same as after a phone's answer.
  if (done.length) await autoRevealIfReady();
  return Response.json({ ok: true, done });
}
