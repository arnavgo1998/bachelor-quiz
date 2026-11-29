import { CALL_WHO } from '@/party.config';
import {
  Control, DrinkEvent, DrinkLevel, GameState, GROOM, LADDER, Letter, R1BonusGuess, R1Guess, RoundNo, SAFE_LEVELS,
} from './types';
import { everyoneOf, friendsOf } from './roster';
import { r5Result, r5TurnCount } from './r5';
import { r6Result, r6TurnCount } from './r6';

/** Pure game rules. No I/O here, so it is all unit-testable. */

export const qKey = (r: RoundNo, q: number) => `r${r}:${q}`;
export const isRevealed = (c: Control, r: RoundNo, q: number) => qKey(r, q) in c.revealed;
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

export function roundLength(s: GameState, r: RoundNo): number {
  const c = s.content;
  if (r === 5) return r5TurnCount(s);
  if (r === 6) return r6TurnCount(s);
  return r === 1 ? c.r1.prompts.length : r === 2 ? c.r2.questions.length : r === 3 ? c.r3.questions.length : c.r4.photos.length;
}

/** A round is finished once every one of its questions has been revealed. Empty rounds never count as finished. */
export function roundDone(s: GameState, r: RoundNo): boolean {
  if (r === 5 || r === 6) return false;
  const len = roundLength(s, r);
  return len > 0 && Array.from({ length: len }, (_, q) => q).every((q) => isRevealed(s.control, r, q));
}

/**
 * The next round still to play after `from`. Rounds already played are passed over, and a round
 * skipped earlier comes back at the end once it has questions. null = go to the final.
 */
export function nextRound(s: GameState, from: RoundNo): RoundNo | null {
  for (let r = from + 1; r <= 4; r++) if (!roundDone(s, r as RoundNo)) return r as RoundNo;
  for (let r = 1; r < from; r++) if (roundLength(s, r as RoundNo) > 0 && !roundDone(s, r as RoundNo)) return r as RoundNo;
  return null;
}

/* ───────────── Round 1: Top 6 Feud ───────────── */

export function r1Order(c: Control, q: number): string[] {
  const friends = friendsOf(c);
  const s = q % friends.length;
  return [...friends.slice(s), ...friends.slice(0, s)];
}
export const r1GroomList = (s: GameState, q: number) => (s.data[`g1:${q}`] as string[] | undefined) ?? null;
export const r1Guess = (s: GameState, q: number, name: string) => (s.data[`a1:${q}:${name}`] as R1Guess | undefined) ?? null;
export const r1Points = (match: number) => (match > 0 ? 7 - match : 0);

export function r1Turn(s: GameState, q: number): { turn: string | null; pending: { name: string; guess: string; id?: string } | null; done: boolean } {
  if (!r1GroomList(s, q)) return { turn: null, pending: null, done: false };
  for (const name of r1Order(s.control, q)) {
    const g = r1Guess(s, q, name);
    if (!g) return { turn: name, pending: null, done: false };
    if (!g.judged) return { turn: null, pending: { name, guess: g.guess }, done: false };
  }
  // every turn is done: in the bonus, the groom judges the oldest unjudged guess next
  const b = r1BonusOn(s, q) ? r1BonusGuesses(s, q).find((g) => !g.judged) : undefined;
  return { turn: null, pending: b ? { name: b.name, guess: b.guess, id: b.id } : null, done: true };
}

/** Same answer, ignoring case, spaces, punctuation, accents and a trailing plural "s". */
export function sameAnswer(a: string, b: string): boolean {
  const n = (s: string) => {
    const x = s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
    return x.length > 3 ? x.replace(/s$/, '') : x;
  };
  const x = n(a);
  return x.length > 0 && x === n(b);
}

/** If a guess is plainly one of the groom's still-hidden answers, its rank (1-6); otherwise null and the groom judges. */
export function r1AutoMatch(list: string[], guess: string, found: Record<number, string>): number | null {
  const i = list.findIndex((ans, k) => !found[k + 1] && sameAnswer(ans, guess));
  return i >= 0 ? i + 1 : null;
}

/** rank (1-6) → who found it */
export function r1Found(s: GameState, q: number): Record<number, string> {
  return Object.fromEntries(Object.entries(r1FoundBy(s, q)).map(([k, v]) => [k, v.name]));
}

/** Who found each tile, and whether it was in the bonus. Turns first, then bonus guesses in the order they were sent. */
export function r1FoundBy(s: GameState, q: number): Record<number, { name: string; bonus?: string }> {
  const out: Record<number, { name: string; bonus?: string }> = {};
  for (const name of friendsOf(s.control)) {
    const g = r1Guess(s, q, name);
    if (g?.judged && g.match > 0 && !out[g.match]) out[g.match] = { name };
  }
  for (const g of r1BonusGuesses(s, q)) if (g.judged && g.match > 0 && !out[g.match]) out[g.match] = { name: g.name, bonus: g.id };
  return out;
}

/* Bonus "go again": after every turn, anyone can guess. First right answer wins the tile, for half points. */
export const r1BonusOn = (s: GameState, q: number) => !!s.data[`b1on:${q}`];
export const r1BonusPoints = (match: number) => (match > 0 ? Math.ceil(r1Points(match) / 2) : 0);
export function r1BonusGuesses(s: GameState, q: number): (R1BonusGuess & { id: string })[] {
  const pre = `bg1:${q}:`;
  return Object.entries(s.data)
    .filter(([k]) => k.startsWith(pre))
    .map(([k, v]) => ({ ...(v as R1BonusGuess), id: k.slice(pre.length) }))
    .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
}

/* "That's funny": the groom can give a point to an answer he loved, on his list or not. */
export const FUNNY_PTS = 1;
export const FUNNY_CAP = 3;
export function r1FunnyCount(s: GameState, q: number): number {
  return friendsOf(s.control).filter((n) => r1Guess(s, q, n)?.funny).length + r1BonusGuesses(s, q).filter((g) => g.funny).length;
}

/* ───────────── Round 2: Don't Go Over ───────────── */

export function r2Guesses(s: GameState, q: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const name of friendsOf(s.control)) {
    const v = num(s.data[`a2:${q}:${name}`]);
    if (v !== undefined) out[name] = v;
  }
  return out;
}
export const r2Answer = (s: GameState, q: number) => num(s.data[`g2:${q}`]) ?? null;

export function r2Result(answer: number, guesses: Record<string, number>) {
  const entries = Object.entries(guesses);
  const under = entries.filter(([, v]) => v <= answer);
  const busts = entries.filter(([, v]) => v > answer).map(([n]) => n);
  if (!under.length) return { winners: [] as string[], exact: false, busts, furthest: [] as string[] };
  const best = Math.max(...under.map(([, v]) => v));
  const worst = Math.min(...under.map(([, v]) => v));
  const winners = under.filter(([, v]) => v === best).map(([n]) => n);
  const furthest = worst < best ? under.filter(([, v]) => v === worst).map(([n]) => n) : [];
  return { winners, exact: best === answer, busts, furthest };
}

/* ───────────── Round 3: the KBC-style ladder ───────────── */

export const participants = (c: Control, r: 3 | 4) => [...friendsOf(c).filter((p) => p !== c.sitOut[r]), GROOM];

export function r3Ladder(n: number): number[] {
  if (n <= LADDER.length) return LADDER.slice(0, n);
  const out = [...LADDER];
  while (out.length < n) out.push(out[out.length - 1] + 20);
  return out;
}
export const r3Safe = (n: number) => SAFE_LEVELS.filter((l) => l < n);

export type R3Status = {
  status: 'climbing' | 'walked' | 'out' | 'won';
  level: number; // where you stand on the ladder now
  banked: number;
  /** Most recent question you fell on. Nobody is knocked out: a fall drops you to your last safe level. */
  fellAt?: number;
  lost?: number;
  falls?: { q: number; lost: number }[];
  walkedAt?: number;
};

/** Where a player stands after every revealed question (and a walk on the current one). No knockouts. */
export function r3Status(s: GameState, name: string): R3Status {
  const qs = s.content.r3.questions;
  const ladder = r3Ladder(qs.length);
  const safe = r3Safe(qs.length);
  const walkQ = num(s.data[`w3:${name}`]);
  let level = 0;
  const falls: { q: number; lost: number }[] = [];
  const last = () => (falls.length ? { fellAt: falls[falls.length - 1].q, lost: falls[falls.length - 1].lost, falls } : {});
  for (let i = 0; i < qs.length; i++) {
    if (walkQ !== undefined && walkQ <= i) return { status: 'walked', level, banked: ladder[level - 1] ?? 0, walkedAt: walkQ, ...last() };
    if (!isRevealed(s.control, 3, i)) break;
    const ans = s.data[`a3:${i}:${name}`] as Letter | undefined;
    if (!ans) continue; // missed it: stay put
    if (ans === qs[i].answer) {
      level++;
      if (level === qs.length) return { status: 'won', level, banked: ladder[level - 1] };
    } else {
      const safeLevel = Math.max(0, ...safe.filter((l) => l <= level));
      falls.push({ q: i, lost: level - safeLevel });
      level = safeLevel;
    }
  }
  return { status: 'climbing', level, banked: ladder[level - 1] ?? 0, ...last() };
}

/** Which two wrong options a player's 50:50 removes (stable per player + question). */
export function r3FiftyRemoves(answer: Letter, name: string, q: number): Letter[] {
  const wrong = (['A', 'B', 'C', 'D'] as Letter[]).filter((l) => l !== answer);
  const seed = [...(name + q)].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const keep = wrong[seed % 3];
  return wrong.filter((l) => l !== keep);
}

/* ───────────── Round 4: When's That the groom ───────────── */

export const r4Points = (diff: number) => (diff === 0 ? 3 : diff === 1 ? 2 : diff === 2 ? 1 : 0);
export function r4Guesses(s: GameState, q: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const name of participants(s.control, 4)) {
    const v = num(s.data[`a4:${q}:${name}`]);
    if (v !== undefined) out[name] = v;
  }
  return out;
}

/* ───────────── Scores ───────────── */

export type ScoreRow = { name: string; rounds: number[]; avg: boolean[]; adj: number; total: number };
export type GroomCard = { round: 3 | 4; score: number; rank: number; of: number; played: boolean };

function roundScores(s: GameState, r: RoundNo): Record<string, number> {
  const out: Record<string, number> = {};
  const c = s.control;
  if (r === 1) {
    for (let q = 0; q < s.content.r1.prompts.length; q++)
      for (const name of friendsOf(s.control)) {
        const g = r1Guess(s, q, name);
        if (g?.judged) out[name] = (out[name] ?? 0) + r1Points(g.match) + (g.funny ? FUNNY_PTS : 0);
      }
    for (let q = 0; q < s.content.r1.prompts.length; q++) {
      for (const [rank, f] of Object.entries(r1FoundBy(s, q))) if (f.bonus) out[f.name] = (out[f.name] ?? 0) + r1BonusPoints(Number(rank));
      for (const g of r1BonusGuesses(s, q)) if (g.judged && g.funny) out[g.name] = (out[g.name] ?? 0) + FUNNY_PTS;
    }
  } else if (r === 2) {
    for (let q = 0; q < s.content.r2.questions.length; q++) {
      const a = r2Answer(s, q);
      if (!isRevealed(c, 2, q) || a === null) continue;
      const res = r2Result(a, r2Guesses(s, q));
      for (const w of res.winners) out[w] = (out[w] ?? 0) + (res.exact ? 5 : 3);
    }
  } else if (r === 3) {
    if (!s.content.r3.questions.some((_, i) => isRevealed(c, 3, i))) return out;
    for (const name of participants(c, 3)) out[name] = r3Status(s, name).banked;
  } else if (r === 6) {
    for (let q = 0; q < r6TurnCount(s); q++) {
      if (!isRevealed(c, 6, q)) continue;
      const res = r6Result(s, q);
      if (res && res.pts) out[res.turn.den] = (out[res.turn.den] ?? 0) + res.pts;
    }
  } else if (r === 5) {
    for (let q = 0; q < r5TurnCount(s); q++) {
      if (!isRevealed(c, 5, q)) continue;
      const res = r5Result(s, q);
      if (!res) continue;
      for (const g of res.guesses) out[g.name] = (out[g.name] ?? 0) + g.pts;
      out[res.turn.giver] = (out[res.turn.giver] ?? 0) + res.giverPts;
    }
  } else {
    s.content.r4.photos.forEach((p, q) => {
      if (!isRevealed(c, 4, q)) return;
      for (const [name, v] of Object.entries(r4Guesses(s, q))) out[name] = (out[name] ?? 0) + r4Points(Math.abs(v - p.age));
    });
  }
  return out;
}

const roundStarted = (s: GameState, r: RoundNo) =>
  Array.from({ length: roundLength(s, r) }, (_, q) => q).some((q) => isRevealed(s.control, r, q)) ||
  (r === 1 && Object.keys(s.data).some((k) => k.startsWith('a1:')));

export function computeScores(s: GameState): { rows: ScoreRow[]; groom: GroomCard[]; played: boolean[] } {
  const per = ([1, 2, 3, 4, 5, 6] as RoundNo[]).map((r) => roundScores(s, r));
  const rows: ScoreRow[] = friendsOf(s.control).map((name) => {
    const avg = [false, false, false, false, false, false];
    const rounds = per.map((sc, i) => {
      const r = (i + 1) as RoundNo;
      if ((r === 3 || r === 4) && s.control.sitOut[r] === name) {
        avg[i] = true;
        if (!roundStarted(s, r)) return 0;
        const others = friendsOf(s.control).filter((p) => p !== name).map((p) => sc[p] ?? 0);
        return Math.round(others.reduce((a, b) => a + b, 0) / others.length);
      }
      return sc[name] ?? 0;
    });
    const adj = num(s.data[`adj:${name}`]) ?? 0;
    return { name, rounds, avg, adj, total: rounds.reduce((a, b) => a + b, 0) + adj };
  });
  rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

  const groom: GroomCard[] = ([3, 4] as const).map((r) => {
    const sc = per[r - 1];
    const field = participants(s.control, r);
    const mine = sc[GROOM] ?? 0;
    const rank = 1 + field.filter((p) => p !== GROOM && (sc[p] ?? 0) > mine).length;
    return { round: r, score: mine, rank, of: field.length, played: roundStarted(s, r) };
  });
  return { rows, groom, played: ([1, 2, 3, 4, 5, 6] as RoundNo[]).map((r) => roundStarted(s, r)) };
}

/* ───────────── Drinks ───────────── */

function ev(level: DrinkLevel | undefined, e: Omit<DrinkEvent, 'amount'> & { amount: number }): DrinkEvent | null {
  if (!level || level === 'off') return null;
  return { ...e, amount: level === 'shots' ? 1 : e.amount, key: e.key + ':' + level };
}
export const drinkUnit = (level: DrinkLevel, n: number) =>
  level === 'shots' ? (n === 1 ? 'shot' : 'shots') : n === 1 ? 'sip' : 'sips';

/** Drink calls for the question on screen right now. Each carries its own level snapshot. */
export function drinksNow(s: GameState): (DrinkEvent & { level: DrinkLevel })[] {
  const c = s.control;
  const { round: r, q } = c;
  const out: (DrinkEvent & { level: DrinkLevel })[] = [];
  const push = (level: DrinkLevel | undefined, e: DrinkEvent) => {
    const x = ev(level, e);
    if (x) out.push({ ...x, level: level! });
  };
  if (c.stage !== 'question' && c.stage !== 'reveal') return out;
  const revealLevel = c.revealed[qKey(r, q)];

  if (r === 1) {
    for (const name of friendsOf(s.control)) {
      const g = r1Guess(s, q, name);
      if (g?.judged && g.match === 0 && !g.skipped && !g.funny) push(g.drink, { key: `r1:${q}:strike:${name}`, name, amount: 1, reason: 'Strike' });
    }
    if (revealLevel && !r1Found(s, q)[1])
      for (const name of friendsOf(s.control)) push(revealLevel, { key: `r1:${q}:no1`, name, amount: 1, reason: 'Nobody found his #1' });
  }
  if (r === 2 && revealLevel) {
    const a = r2Answer(s, q);
    if (a !== null) {
      const res = r2Result(a, r2Guesses(s, q));
      for (const n of res.busts) push(revealLevel, { key: `r2:${q}:bust:${n}`, name: n, amount: 1, reason: 'Went over' });
      for (const n of res.furthest) push(revealLevel, { key: `r2:${q}:far:${n}`, name: n, amount: 1, reason: 'Furthest under' });
      if (!res.winners.length && res.busts.length) push(revealLevel, { key: `r2:${q}:allbust`, name: GROOM, amount: 1, reason: 'Everyone went over. Groom drinks.' });
      if (res.exact) for (const n of res.winners) push(revealLevel, { key: `r2:${q}:give:${n}`, name: n, amount: 2, give: true, reason: 'Exact! Hands out' });
    }
  }
  if (r === 3) {
    if (revealLevel)
      for (const name of participants(c, 3)) {
        const st = r3Status(s, name);
        const fall = st.falls?.find((f) => f.q === q);
        if (fall) push(revealLevel, { key: `r3:${q}:wrong:${name}`, name, amount: Math.max(1, fall.lost), reason: 'Wrong answer' });
        if (st.status === 'walked' && st.walkedAt === q) push(revealLevel, { key: `r3:${q}:walk:${name}`, name, amount: 1, reason: 'Walked away' });
      }
    if (c.partnerCall !== 'unused' && c.partnerCallQ === q)
      for (const name of participants(c, 3)) push(c.revealed['r3:call'], { key: `r3:call:${name}`, name, amount: 1, reason: `Called ${CALL_WHO}` });
  }
  if (r === 6 && revealLevel) {
    const res = r6Result(s, q);
    if (res && res.diff !== null) {
      if (res.diff === 0) push(revealLevel, { key: `r6:${q}:exact`, name: res.turn.den, amount: 2, give: true, reason: 'Exact! Hands out' });
      else if (res.diff >= 25)
        for (const name of everyoneOf(s.control)) if (name !== res.turn.den && s.players[name]) push(revealLevel, { key: `r6:${q}:hints:${name}`, name, amount: 1, reason: 'Bad hints' });
    }
  }
  if (r === 5 && revealLevel) {
    const res = r5Result(s, q);
    if (res && res.guesses.length) {
      if (res.guesses.every((g) => g.pts === 0)) push(revealLevel, { key: `r5:${q}:giver`, name: res.turn.giver, amount: 1, reason: 'Nobody got your clue' });
      const far = Math.max(...res.guesses.map((g) => Math.abs(g.value - res.turn.target)));
      if (far >= 30) for (const g of res.guesses) if (Math.abs(g.value - res.turn.target) === far) push(revealLevel, { key: `r5:${q}:far:${g.name}`, name: g.name, amount: 1, reason: 'Furthest off' });
    }
  }
  if (r === 4 && revealLevel) {
    const photo = s.content.r4.photos[q];
    if (photo)
      for (const [name, v] of Object.entries(r4Guesses(s, q))) {
        const diff = Math.abs(v - photo.age);
        if (name === GROOM && diff > 0) push(revealLevel, { key: `r4:${q}:groom`, name, amount: 2, reason: 'Got the year of his own photo wrong' });
        else if (diff >= 5) push(revealLevel, { key: `r4:${q}:far:${name}`, name, amount: 1, reason: `Off by ${diff} years` });
      }
  }
  return out;
}
