import { NextRequest } from 'next/server';
import { ActionError, runAction } from '@/lib/actions';
import { identify } from '@/lib/auth';
import { claimRequest, loadState } from '@/lib/store';
import { AUTO_ID, everyoneIn } from '@/lib/auto';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body.type !== 'string') return Response.json({ error: 'Bad request' }, { status: 400 });
  try {
    if (typeof body.rid === 'string' && body.rid.length <= 64 && !(await claimRequest(body.rid))) return Response.json({ ok: true, repeat: true });
    await runAction(await loadState(), identify(req), body);
    // Everyone awake has answered → reveal straight away (once per question).
    const s = await loadState();
    if (s.control.auto !== false && everyoneIn(s) && (await claimRequest(`areveal:${s.control.round}:${s.control.q}:${Object.keys(s.control.revealed).length}`)))
      await runAction(s, AUTO_ID, { type: 'advance' }).catch(() => {});
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof ActionError) return Response.json({ error: e.message }, { status: 400 });
    console.error(e);
    return Response.json({ error: 'Something broke. Try again.' }, { status: 500 });
  }
}
