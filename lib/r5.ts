import { PARTY } from '@/party.config';
import { GameState, GROOM } from './types';
import { everyoneOf } from './roster';

const W = PARTY.partner;

/** Round V · Mind Meld. Endless. One person sees a secret spot on a dial between two opposites,
 *  gives a one-line clue, and everyone else guesses where it is. */

export const R5_CARDS: [string, string][] = [
  ['Cold', 'Hot'], ['Overrated', 'Underrated'], ['Cheap', 'Expensive'], ['Boring', 'Exciting'],
  ['Bad advice', 'Good advice'], [`${GROOM} would never`, `${GROOM} does this weekly`], ...(W ? [[`${W} would hate it`, `${W} would love it`] as [string, string]] : []),
  ['Worst wedding gift', 'Best wedding gift'], ['Normal pet', 'Weird pet'], ['Useless superpower', 'Useful superpower'],
  ['Sober idea', '3am idea'], ['Smells bad', 'Smells great'], ['Forgettable', 'Iconic'], ['Healthy', 'Unhealthy'],
  ['Mild', 'Spicy'], ['Underpaid job', 'Overpaid job'], ['Red flag', 'Green flag'], ['Introvert activity', 'Extrovert activity'],
  ['Bad movie', 'Great movie'], ['Snack', 'Meal'], ['Villain', 'Hero'], ['Rough honeymoon spot', 'Dream honeymoon spot'],
  ['Uncle energy', 'Gen Z energy'], ['Tiny', 'Huge'], ['Low effort', 'High effort'], ['Dance floor flop', 'Dance floor banger'],
  ['Dad joke', 'Actually funny'], ['Bad first date', 'Great first date'], ['Ancient', 'Brand new'], ['Safe', 'Dangerous'],
  ['Quiet', 'Loud'], ['Basic', 'Fancy'], ['Bollywood flop', 'Bollywood blockbuster'], ['Worst party guest', 'Best party guest'],
  ['Office small talk', 'Deep 2am conversation'], ['Hide it from your mom', 'Show it to your mom'], ['Easy to cancel', 'Impossible to cancel'],
  ['Hangover cure myth', 'Hangover cure that works'], ['Lazy Sunday', 'Productive Sunday'], ['Terrible husband move', 'Perfect husband move'],
  ['Bad tattoo idea', 'Good tattoo idea'], ['Mainstream', 'Niche'], ['Guilty pleasure', 'Proud pleasure'], ['Soft', 'Hard'],
  ['Feels like 18', 'Feels like 40'], ['Worth the hype', 'Not worth the hype'], ['Wedding must-have', 'Wedding waste of money'],
];

export type R5Turn = { giver: string; card: number; target: number };
/** 'groom' = the groom gives every clue. 'all' = everyone takes turns. Stored at `m5`. */
export type R5Mode = 'groom' | 'all';
export const r5Mode = (s: GameState): R5Mode => (s.data.m5 === 'all' ? 'all' : 'groom');

export const r5Turn = (s: GameState, q: number) => s.data[`t5:${q}`] as R5Turn | undefined;
export const r5TurnCount = (s: GameState) => Object.keys(s.data).filter((k) => k.startsWith('t5:')).length;

/** A fresh turn: the next joined person gives the clue, on a card not used yet, with a random target. */
export function r5NewTurn(s: GameState, q: number): R5Turn {
  const everyone = everyoneOf(s.control);
  const pool = everyone.filter((n) => s.players[n] && !s.data[`away:${n}`]);
  const people = pool.length ? pool : everyone;
  const used = new Set(Object.entries(s.data).filter(([k]) => k.startsWith('t5:')).map(([, v]) => (v as R5Turn).card));
  const fresh = R5_CARDS.map((_, i) => i).filter((i) => !used.has(i));
  const deck = fresh.length ? fresh : R5_CARDS.map((_, i) => i);
  return {
    giver: r5Mode(s) === 'groom' ? GROOM : people[q % people.length],
    card: deck[Math.floor(Math.random() * deck.length)],
    target: 5 + Math.floor(Math.random() * 91),
  };
}

/** Points by how far the guess is from the target on a 0–100 dial. */
export const R5_BANDS = [{ within: 4, pts: 4 }, { within: 9, pts: 3 }, { within: 14, pts: 2 }, { within: 19, pts: 1 }];
export const r5Points = (diff: number) => R5_BANDS.find((b) => diff <= b.within)?.pts ?? 0;

export function r5Guesses(s: GameState, q: number): Record<string, number> {
  const out: Record<string, number> = {};
  const pre = `a5:${q}:`;
  for (const [k, v] of Object.entries(s.data)) if (k.startsWith(pre) && typeof v === 'number') out[k.slice(pre.length)] = v;
  return out;
}

/** Everyone's points for one turn. The clue giver gets the room's average, so a good clue pays. */
export function r5Result(s: GameState, q: number) {
  const t = r5Turn(s, q);
  if (!t) return null;
  const guesses = Object.entries(r5Guesses(s, q))
    .filter(([name]) => name !== t.giver)
    .map(([name, value]) => ({ name, value, pts: r5Points(Math.abs(value - t.target)) }))
    .sort((a, b) => Math.abs(a.value - t.target) - Math.abs(b.value - t.target));
  const giverPts = guesses.length ? Math.round(guesses.reduce((a, g) => a + g.pts, 0) / guesses.length) : 0;
  return { turn: t, guesses, giverPts };
}
