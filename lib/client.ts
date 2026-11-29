'use client';
import { GROOM } from '@/lib/types';
import { CALL_WHO, ROUND3 } from '@/party.config';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { View } from './view';

/** Every screen polls ~1/s. A locked phone just catches up on its next poll. */
export function useGame(kind: 'tv' | 'host' | 'play') {
  const [view, setView] = useState<View | null>(null);
  const [offline, setOffline] = useState(false);
  const v = useRef(-1);
  const k = useRef('');

  const tick = useCallback(async () => {
    try {
      const r = await fetch(`/api/state?view=${kind}&v=${v.current}&k=${encodeURIComponent(k.current)}`, { cache: 'no-store' });
      const j = await r.json();
      if (!j.same) {
        v.current = j.view.v;
        k.current = j.k;
        setView(j.view);
      }
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, [kind]);

  useEffect(() => {
    let alive = true;
    let t: ReturnType<typeof setTimeout>;
    const loop = async () => {
      await tick();
      if (alive) t = setTimeout(loop, document.hidden ? 5000 : kind === 'tv' ? 800 : 1000);
    };
    loop();
    const wake = () => { if (!document.hidden) tick(); };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    return () => {
      alive = false;
      clearTimeout(t);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
    };
  }, [tick, kind]);

  const refresh = useCallback(() => { v.current = -1; return tick(); }, [tick]);
  return { view, offline, refresh };
}

class HttpError extends Error {}
const rid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/**
 * Phones (Safari especially) sometimes drop the first request on a stale connection ("Load failed").
 * Retry those silently. Game actions carry an id so the server ignores a retry it already applied.
 */
export async function post(url: string, body: unknown, method = 'POST') {
  const payload = url === '/api/action' && body && typeof body === 'object' ? { rid: rid(), ...(body as object) } : body;
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), cache: 'no-store' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new HttpError(j.error || 'Something went wrong');
      return j;
    } catch (e) {
      if (e instanceof HttpError) throw e;
      if (attempt >= 3) throw new Error('Couldn’t reach the game. Check your signal and try again.');
      await new Promise((res) => setTimeout(res, [150, 400, 900][attempt]));
    }
  }
}

/** Fire an action, surface errors as a toast, refresh immediately on success. */
export function useActions(refresh: () => Promise<void>) {
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);
  const act = useCallback(
    async (type: string, payload: Record<string, unknown> = {}) => {
      setBusy(true);
      try {
        await post('/api/action', { type, ...payload });
        await refresh();
        return true;
      } catch (e) {
        setToast((e as Error).message);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [refresh],
  );
  return { act, toast, setToast, busy };
}

export const fmt = (n: number) => n.toLocaleString('en-IN');
export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];
/** Whole seconds left on a server countdown (ms at the time the view was built), ticking locally. null = no countdown. */
export function useCountdown(ms: number | null | undefined, key: unknown): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (ms === null || ms === undefined) { setLeft(null); return; }
    const end = Date.now() + ms;
    const tick = () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [ms === null || ms === undefined, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return left;
}

export const ROUND_NAMES = ['', 'Top 6 Feud', "Don't Go Over", ROUND3, `When's That ${GROOM}?`, 'Mind Meld', 'The Den'];
export const ROUND_RULES: string[][] = [
  [],
  [`${GROOM} secretly ranks his top 6.`, `One guess each, in turn. ${GROOM} judges.`, '#1 is worth 6 points, #6 is worth 1.'],
  [`${GROOM} types the real number.`, 'Closest without going over: +3.', 'Exact: +5. Everyone over? Nobody scores.'],
  ['Everyone climbs the ladder at once.', 'Wrong answer drops you to your last safe level.', `Your own 50:50 and Audience Poll. One Call ${CALL_WHO} for the group.`],
  [`A mystery photo of ${GROOM}.`, 'Guess the year it was taken.', 'Exact +3 · within 1 year +2 · within 2 years +1.'],
  ['One of you secretly sees a spot on the dial and gives a one-line clue.', 'Everyone else slides to where they think it is.', 'Bullseye +4, then 3, 2, 1. The clue giver gets the room’s average. It never ends.'],
  ['One of you goes in the den. Everyone else sees a secret number (1–100) and a topic.', 'Each of you gives a hint out loud, in that topic. Don’t say the number!', 'The den guesses. Exact +5, then 4, 3, 2, 1 the further off. It never ends.'],
];
