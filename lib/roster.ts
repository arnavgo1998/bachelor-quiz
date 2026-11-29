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
