import { Redis } from '@upstash/redis';
import repoContent from '@/content/rounds.json';
import { PARTY } from '@/party.config';
import { mergeRosterFields } from './roster';
import { Content, Control, GameState, INITIAL_CONTROL, Player } from './types';

/**
 * Tiny storage layer. Upstash Redis in production (added from Vercel → Storage),
 * an in-memory fallback for local dev so the whole game runs with zero setup.
 */
const P = PARTY.storagePrefix;
const K = {
  version: P + 'version',
  control: P + 'control',
  players: P + 'players',
  data: P + 'data',
  history: P + 'history',
  content: (r: number) => P + 'content:r' + r,
  photo: (id: string) => P + 'photo:' + id,
};

type Op = { t: 'set'; k: string; v: string } | { t: 'hset'; k: string; f: string; v: string } | { t: 'hdel'; k: string; f: string };

interface Backend {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  del(key: string): Promise<void>;
  incr(key: string): Promise<number>;
  hgetall(key: string): Promise<Record<string, string>>;
  hset(key: string, field: string, value: string): Promise<void>;
  hdel(key: string, field: string): Promise<void>;
  lpush(key: string, value: string, keep: number): Promise<void>;
  lpop(key: string): Promise<string | null>;
  claim(key: string, ttlSec: number): Promise<boolean>;
  /** Several writes applied together (one MULTI on Redis). */
  batch(ops: Op[]): Promise<void>;
  readAll(): Promise<[string | null, string | null, (string | null)[], Record<string, string>, Record<string, string>]>;
}

/** With automaticDeserialization off, Upstash returns HGETALL as a flat [field, value, …] list. Normalise to an object. */
function toHash(x: unknown): Record<string, string> {
  if (!x) return {};
  if (Array.isArray(x)) {
    const out: Record<string, string> = {};
    for (let i = 0; i + 1 < x.length; i += 2) out[String(x[i])] = String(x[i + 1]);
    return out;
  }
  return x as Record<string, string>;
}

function redisBackend(url: string, token: string): Backend {
  const r = new Redis({ url, token, automaticDeserialization: false });
  return {
    get: (k) => r.get<string>(k),
    set: async (k, v) => { await r.set(k, v); },
    del: async (k) => { await r.del(k); },
    incr: (k) => r.incr(k),
    hgetall: async (k) => toHash(await r.hgetall(k)),
    hset: async (k, f, v) => { await r.hset(k, { [f]: v }); },
    hdel: async (k, f) => { await r.hdel(k, f); },
    lpush: async (k, v, keep) => { await r.pipeline().lpush(k, v).ltrim(k, 0, keep - 1).exec(); },
    lpop: (k) => r.lpop<string>(k),
    claim: async (k, ttl) => (await r.set(k, '1', { nx: true, ex: ttl })) === 'OK',
    batch: async (ops) => {
      if (!ops.length) return;
      const tx = r.multi();
      for (const o of ops) {
        if (o.t === 'set') tx.set(o.k, o.v);
        else if (o.t === 'hset') tx.hset(o.k, { [o.f]: o.v });
        else tx.hdel(o.k, o.f);
      }
      await tx.exec();
    },
    readAll: async () => {
      const res = await r
        .pipeline()
        .get(K.version)
        .get(K.control)
        .mget(K.content(1), K.content(2), K.content(3), K.content(4))
        .hgetall(K.players)
        .hgetall(K.data)
        .exec();
      return [
        res[0] as string | null,
        res[1] as string | null,
        res[2] as (string | null)[],
        toHash(res[3]),
        toHash(res[4]),
      ];
    },
  };
}

type Mem = { kv: Map<string, string>; h: Map<string, Map<string, string>>; l: Map<string, string[]> };
function memoryBackend(): Backend {
  const g = globalThis as unknown as { __uqMem?: Mem };
  const m = (g.__uqMem ??= { kv: new Map(), h: new Map(), l: new Map() });
  const hash = (k: string) => { if (!m.h.has(k)) m.h.set(k, new Map()); return m.h.get(k)!; };
  const b: Backend = {
    get: async (k) => m.kv.get(k) ?? null,
    set: async (k, v) => { m.kv.set(k, v); },
    del: async (k) => { m.kv.delete(k); m.h.delete(k); m.l.delete(k); },
    incr: async (k) => { const n = Number(m.kv.get(k) ?? 0) + 1; m.kv.set(k, String(n)); return n; },
    hgetall: async (k) => Object.fromEntries(hash(k)),
    hset: async (k, f, v) => { hash(k).set(f, v); },
    hdel: async (k, f) => { hash(k).delete(f); },
    lpush: async (k, v, keep) => { const a = m.l.get(k) ?? []; a.unshift(v); m.l.set(k, a.slice(0, keep)); },
    lpop: async (k) => (m.l.get(k) ?? []).shift() ?? null,
    // Same as Redis SET NX EX: the lock expires after ttl seconds.
    claim: async (k, ttl) => { const exp = Number(m.kv.get(k) ?? 0); if (exp > Date.now()) return false; m.kv.set(k, String(Date.now() + ttl * 1000)); return true; },
    batch: async (ops) => {
      for (const o of ops) {
        if (o.t === 'set') m.kv.set(o.k, o.v);
        else if (o.t === 'hset') hash(o.k).set(o.f, o.v);
        else hash(o.k).delete(o.f);
      }
    },
    readAll: async () => [
      m.kv.get(K.version) ?? null,
      m.kv.get(K.control) ?? null,
      [1, 2, 3, 4].map((r) => m.kv.get(K.content(r)) ?? null),
      Object.fromEntries(hash(K.players)),
      Object.fromEntries(hash(K.data)),
    ],
  };
  return b;
}

let backend: Backend | null = null;
export function db(): Backend {
  if (backend) return backend;
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  backend = url && token ? redisBackend(url, token) : memoryBackend();
  return backend;
}
export const usingMemory = () => !(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL);

const parse = <T>(s: string | null | undefined, fallback: T): T => {
  if (!s) return fallback;
  try { return JSON.parse(s) as T; } catch { return fallback; }
};

const EMPTY_CONTENT: Content = { r1: { prompts: [] }, r2: { questions: [] }, r3: { questions: [] }, r4: { photos: [] } };

export async function loadControl(): Promise<Control> {
  return { ...INITIAL_CONTROL, ...parse<Partial<Control>>(await db().get(K.control), {}) };
}

export async function getVersion(): Promise<number> {
  return Number((await db().get(K.version)) ?? 0);
}

export async function loadState(): Promise<GameState> {
  const [v, c, contents, players, data] = await db().readAll();
  const control = { ...INITIAL_CONTROL, ...parse<Partial<Control>>(c, {}) };
  // Backstage edits (Redis) win; otherwise fall back to content/rounds.json in the repo.
  const repo = repoContent as unknown as Content;
  const fromRepo = contents.map((x) => !x);
  const contentFull: Content = {
    r1: parse(contents[0], repo.r1 ?? EMPTY_CONTENT.r1),
    r2: parse(contents[1], repo.r2 ?? EMPTY_CONTENT.r2),
    r3: parse(contents[2], repo.r3 ?? EMPTY_CONTENT.r3),
    r4: parse(contents[3], repo.r4 ?? EMPTY_CONTENT.r4),
  };
  const content: Content = {
    ...contentFull,
    r1: { prompts: contentFull.r1.prompts.filter((p) => !p.spare) },
    r2: { questions: contentFull.r2.questions.filter((q) => !q.spare) },
  };
  const ps: Record<string, Player> = {};
  for (const [k, val] of Object.entries(players)) ps[k] = parse(val, { name: k, colour: '#FFB627', joinedAt: 0 });
  const d: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(data)) d[k] = parse(val, null);
  return { control, content, contentFull, fromRepo, players: ps, data: d, version: Number(v ?? 0) };
}

const bump = () => db().incr(K.version);

export async function saveControl(prev: Control, next: Control) {
  await db().lpush(K.history, JSON.stringify(prev), 60);
  await db().set(K.control, JSON.stringify(next));
  await bump();
}
export async function undoControl(): Promise<boolean> {
  const prev = await db().lpop(K.history);
  if (!prev) return false;
  // The roster sits outside undo: undoing a question must not bring back a removed or old name.
  const current = parse<Partial<Control>>(await db().get(K.control), {});
  await db().set(K.control, JSON.stringify({ ...parse<Partial<Control>>(prev, {}), roster: current.roster ?? null }));
  await bump();
  return true;
}
export async function setData(field: string, value: unknown) {
  if (value === null || value === undefined) await db().hdel(K.data, field);
  else await db().hset(K.data, field, JSON.stringify(value));
  await bump();
}
/**
 * Writes a rename in one MULTI: the moved hash fields plus the control. The control is re-read just
 * before writing and only its player-list fields change, so a move made meanwhile isn't undone.
 */
export async function applyStateEdit(prev: GameState, next: { data: Record<string, unknown>; players: Record<string, Player>; control: Control }) {
  const ops: Op[] = [];
  for (const k of Object.keys(prev.data)) if (!(k in next.data)) ops.push({ t: 'hdel', k: K.data, f: k });
  for (const [k, v] of Object.entries(next.data)) if (JSON.stringify(prev.data[k]) !== JSON.stringify(v)) ops.push({ t: 'hset', k: K.data, f: k, v: JSON.stringify(v) });
  for (const k of Object.keys(prev.players)) if (!(k in next.players)) ops.push({ t: 'hdel', k: K.players, f: k });
  for (const [k, v] of Object.entries(next.players)) if (JSON.stringify(prev.players[k]) !== JSON.stringify(v)) ops.push({ t: 'hset', k: K.players, f: k, v: JSON.stringify(v) });
  const latest = { ...INITIAL_CONTROL, ...parse<Partial<Control>>(await db().get(K.control), {}) };
  ops.push({ t: 'set', k: K.control, v: JSON.stringify(mergeRosterFields(latest, next.control)) });
  await db().batch(ops);
  await bump();
}
export async function setPlayer(p: Player) {
  await db().hset(K.players, p.name, JSON.stringify(p));
  await bump();
}
export async function saveRoundContent(round: number, value: unknown) {
  await db().set(K.content(round), JSON.stringify(value));
  await bump();
}
/** Forget Backstage edits for a round so it falls back to the repo file. */
export async function clearRoundContent(round: number) {
  await db().del(K.content(round));
  await bump();
}
export async function savePhoto(id: string, dataUrl: string) {
  await db().set(K.photo(id), dataUrl);
}
export async function getPhoto(id: string) {
  return db().get(K.photo(id));
}
export async function deletePhoto(id: string) {
  await db().del(K.photo(id));
}
/** True the first time a tap's id is seen; false for a retry of the same tap (so retries never double-apply). */
export async function claimRequest(rid: string) {
  return db().claim(P + 'rid:' + rid, 120);
}
/** True at most once per `sec` seconds for this name. Lives outside the game data, so it never makes screens redraw. */
export async function throttle(name: string, sec: number) {
  return db().claim(P + 'throttle:' + name, sec);
}

/** Wipes the game (answers, players, control) but keeps the questions, photos and the edited roster. */
export async function resetGame() {
  const current = parse<Partial<Control>>(await db().get(K.control), {});
  await db().del(K.data);
  await db().del(K.players);
  await db().del(K.history);
  await db().set(K.control, JSON.stringify({ ...INITIAL_CONTROL, roster: current.roster ?? null }));
  await bump();
}
