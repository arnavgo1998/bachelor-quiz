import { PARTY } from '@/party.config';
import { Control, DEFAULT_FRIENDS, GameState, GROOM, Player, RoundNo } from './types';

/** The friend list can be edited mid-party from Backstage. It lives on the control record. */
export const MAX_FRIENDS = 16;
export const MAX_NAME = 16;

export const friendsOf = (c: Control): string[] => c.roster ?? DEFAULT_FRIENDS;
export const everyoneOf = (c: Control): string[] => [...friendsOf(c), GROOM];
/** The groom and the host can't be renamed or removed from Backstage. */
export const isFixed = (name: string) => name === GROOM || name === PARTY.host;

/** Trimmed name, or throws with a message for the host. `except` is the name being renamed. */
export function validateNewName(c: Control, raw: string, except?: string): string {
  const name = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (!name) throw new Error('Type a name');
  if (name.length > MAX_NAME) throw new Error(`Keep names to ${MAX_NAME} characters`);
  // Names end storage keys (`a2:<q>:<name>`), so a colon or a bare number could collide with other keys.
  if (name.includes(':')) throw new Error('Names can’t contain a colon');
  if (/^\d+$/.test(name)) throw new Error('Use letters in the name, not just a number');
  const taken = everyoneOf(c).filter((n) => n !== except).map((n) => n.toLowerCase());
  if (taken.includes(name.toLowerCase())) throw new Error(`${name} is already in the game`);
  if (except === undefined && friendsOf(c).length >= MAX_FRIENDS) throw new Error(`That's the maximum of ${MAX_FRIENDS} players`);
  return name;
}

const NAME_FIELDS = ['name', 'giver', 'den'] as const;

/** Everything stored under `from` moves to `to`: answer keys, name fields in turns and bonus guesses, the player record, sit-outs. */
export function renameInState(s: GameState, from: string, to: string) {
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s.data)) {
    const i = k.lastIndexOf(':');
    const key = i >= 0 && k.slice(i + 1) === from ? `${k.slice(0, i + 1)}${to}` : k;
    let val = v;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const o = v as Record<string, unknown>;
      if (NAME_FIELDS.some((f) => o[f] === from)) val = Object.fromEntries(Object.entries(o).map(([f, x]) => [f, (NAME_FIELDS as readonly string[]).includes(f) && x === from ? to : x]));
    }
    data[key] = val;
  }
  const players: Record<string, Player> = {};
  for (const [n, p] of Object.entries(s.players)) players[n === from ? to : n] = n === from ? { ...p, name: to } : p;
  const c = s.control;
  const sitOut = Object.fromEntries(Object.entries(c.sitOut).map(([r, n]) => [r, n === from ? to : n])) as Partial<Record<RoundNo, string | null>>;
  const control: Control = {
    ...c,
    roster: friendsOf(c).map((n) => (n === from ? to : n)),
    sitOut,
    ...(c.bots ? { bots: c.bots.map((n) => (n === from ? to : n)) } : {}), // TEST-MODE
  };
  return { data, players, control };
}

/** Drops a friend from the game. Their answers stay stored, so adding them back restores their points. */
export function removeFromControl(c: Control, name: string): Control {
  const sitOut = Object.fromEntries(Object.entries(c.sitOut).map(([r, n]) => [r, n === name ? null : n])) as Partial<Record<RoundNo, string | null>>;
  return { ...c, roster: friendsOf(c).filter((n) => n !== name), sitOut };
}

/** Someone removed earlier keeps their answers and selfie, so their name can't be given to anyone else. */
export function nameHasHistory(s: GameState, name: string): boolean {
  const low = name.toLowerCase();
  if (Object.keys(s.players).some((n) => n.toLowerCase() === low)) return true;
  return Object.keys(s.data).some((k) => { const i = k.lastIndexOf(':'); return i >= 0 && k.slice(i + 1).toLowerCase() === low; });
}

/** The Feud's turn order is built from the list, so it can't change while a prompt is live. */
export const rosterLocked = (c: Control): string | null =>
  c.round === 1 && c.stage === 'question' ? 'Finish this Feud prompt first: its turn order depends on the player list' : null;

/**
 * If `name` holds the live Mind Meld clue or is in the Den, the turn moves to the next awake person.
 * Returns the data writes to make (null deletes). Used when skipping someone and when removing them.
 */
export function turnHandOff(s: GameState, name: string): [string, unknown][] {
  const c = s.control;
  if (c.stage !== 'question' || (c.round !== 5 && c.round !== 6)) return [];
  const q = c.q;
  const t = s.data[`t${c.round}:${q}`] as ({ giver?: string; den?: string } & Record<string, unknown>) | undefined;
  if (!t || (c.round === 5 ? t.giver : t.den) !== name) return [];
  const everyone = everyoneOf(c);
  const start = Math.max(0, everyone.indexOf(name));
  const awake = (n: string) => n !== name && !!s.players[n] && !s.data[`away:${n}`];
  const next = [...everyone.slice(start + 1), ...everyone.slice(0, start)].find(awake);
  if (!next) return [];
  if (c.round === 6) return [[`a6:${q}`, null], [`t6:${q}`, { ...t, den: next }]];
  return [[`c5:${q}`, null], [`a5:${q}:${next}`, null], [`t5:${q}`, { ...t, giver: next }]];
}

/** A rename only owns the player-list fields; everything else comes from the latest control so a move made meanwhile isn't undone. */
export const mergeRosterFields = (latest: Control, renamed: Control): Control => ({
  ...latest,
  roster: renamed.roster,
  sitOut: renamed.sitOut,
  ...(renamed.bots ? { bots: renamed.bots } : {}), // TEST-MODE
});
