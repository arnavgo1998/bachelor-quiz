import { isRevealed, participants, r1BonusOn, r1Found, r1Turn, r2Answer, r2Guesses, r3Status } from './logic';
import { r5Turn } from './r5';
import { GameState } from './types';
import { everyoneOf, friendsOf } from './roster';

/** People who fell asleep are switched off by the host. Stored at `away:<name>`. */
export const isAway = (s: GameState, name: string) => !!s.data[`away:${name}`];
export const isActive = (s: GameState, name: string) => !!s.players[name] && !isAway(s, name);

/** True once every awake person who should answer the question on screen has answered. */
export function everyoneIn(s: GameState): boolean {
  const c = s.control;
  const { round: r, q } = c;
  if (c.stage !== 'question' || isRevealed(c, r, q)) return false;
  const has = (k: string) => s.data[k] !== undefined && s.data[k] !== null;
  const need = (names: string[], key: (n: string) => string) => {
    const who = names.filter((n) => isActive(s, n));
    return who.length > 0 && who.every((n) => has(key(n)));
  };
  switch (r) {
    case 2: return r2Answer(s, q) !== null && need(friendsOf(c), (n) => `a2:${q}:${n}`);
    case 3:
      if (c.partnerCall === 'calling') return false;
      return need(participants(c, 3).filter((n) => r3Status(s, n).status === 'climbing'), (n) => `a3:${q}:${n}`);
    case 4: return need(participants(c, 4), (n) => `a4:${q}:${n}`);
    case 5: {
      const t = r5Turn(s, q);
      return !!t && need(everyoneOf(c).filter((n) => n !== t.giver), (n) => `a5:${q}:${n}`);
    }
    case 6: return typeof s.data[`a6:${q}`] === 'number';
    default: return false; // the Feud stays with the host (turns, judging, bonus)
  }
}

/** Reveal animation + 7 seconds, per round. */
export const AUTO_NEXT_MS: Record<number, number> = { 1: 12000, 2: 17000, 3: 11000, 4: 11000, 5: 12000, 6: 10500 };

export const AUTO_ID = { name: null, isGroom: false, isAdmin: true, isSuper: false, crew: null };

/** How long after a reveal auto pilot moves on. Don't Go Over reveals one guess at a time, so it grows with the room. */
export function autoNextMs(s: GameState): number {
  const r = s.control.round;
  if (r === 2) {
    const n = Object.keys(r2Guesses(s, s.control.q)).length;
    return Math.max(AUTO_NEXT_MS[2], 1700 + n * 650 + 300 + 2500 + 7000); // matches ClosestReveal's timeline in components/tv/rounds.tsx
  }
  return AUTO_NEXT_MS[r] ?? 14000;
}

/** Feud: every turn is judged and tiles are still hidden, so auto pilot starts the fastest-finger bonus. */
export function bonusDue(s: GameState): boolean {
  const c = s.control;
  if (c.auto === false || c.round !== 1 || c.stage !== 'question' || isRevealed(c, 1, c.q)) return false;
  return r1Turn(s, c.q).done && !r1BonusOn(s, c.q) && Object.keys(r1Found(s, c.q)).length < 6;
}

export const BONUS_MS = 30000;
/** The auto pilot bonus is over: time's up (or the board is full) and no guess is still waiting for the groom. */
export function bonusOver(s: GameState, now = Date.now()): boolean {
  const c = s.control;
  if (c.auto === false || c.round !== 1 || c.stage !== 'question' || isRevealed(c, 1, c.q)) return false;
  if (!r1BonusOn(s, c.q) || c.bonusEnds?.q !== c.q) return false;
  if (r1Turn(s, c.q).pending) return false;
  return now >= c.bonusEnds.at || Object.keys(r1Found(s, c.q)).length >= 6;
}
