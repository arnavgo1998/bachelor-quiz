import { everyoneOf } from '@/lib/roster';
import { NextRequest } from 'next/server';
import { identify } from '@/lib/auth';
import { claimRequest, getVersion, loadControl, loadState } from '@/lib/store';
import { runAction } from '@/lib/actions';
import { autoRevealIfReady } from '@/lib/autopilot';
import { AUTO_ID } from '@/lib/auto';
import { buildView, roleFor } from '@/lib/view';

export const dynamic = 'force-dynamic';

/** Polled about once a second by every screen. Unchanged → one tiny Redis read. */
export async function GET(req: NextRequest) {
  const id = identify(req);
  const asked = req.nextUrl.searchParams.get('view');
  const known = Number(req.nextUrl.searchParams.get('v') ?? -1);
  const key = req.nextUrl.searchParams.get('k') ?? '';
  const role = roleFor(asked, id);
  // The TV's poll is the clock: when a reveal's countdown runs out, move on (once).
  if (asked === 'tv') {
    const c = await loadControl();
    if (c.stage === 'reveal' && c.auto !== false && c.autoNextAt && Date.now() >= c.autoNextAt && (await claimRequest(`anext:${c.autoNextAt}`)))
      await runAction(await loadState(), AUTO_ID, { type: 'advance' }).catch(() => {});
    // Feud bonus buzzer: once its 30 seconds are up, auto pilot reveals the board (after any last judging).
    const be = c.bonusEnds;
    if (c.round === 1 && c.stage === 'question' && c.auto !== false && be && be.q === c.q && Date.now() >= be.at) await autoRevealIfReady();
  }
  const myKey = `${role}|${id.name ?? ''}|${id.isAdmin ? 1 : 0}|${id.crew ?? ''}`;
  if (known >= 0 && key === myKey && (await getVersion()) === known) {
    return Response.json({ same: true }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const s = await loadState();
  // Someone the host removed or renamed is shown the join screen again.
  const me = role === 'tv' || role === 'host' || !id.name || !everyoneOf(s.control).includes(id.name) ? null : id.name;
  return Response.json({ view: buildView(s, role, me, id.isAdmin, id.crew), k: myKey }, { headers: { 'Cache-Control': 'no-store' } });
}
