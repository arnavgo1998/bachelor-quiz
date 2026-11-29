import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_PASSWORD, adminCookie, cookieOpts, GROOM_PIN, whoCookie } from '@/lib/auth';
import { everyoneOf } from '@/lib/roster';
import { loadState, setPlayer } from '@/lib/store';
import { COLOURS, GROOM } from '@/lib/types';

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => ({}));
  if (b.kind === 'admin') {
    if (String(b.password ?? '') !== ADMIN_PASSWORD()) return NextResponse.json({ error: 'Wrong password' }, { status: 401 });
    const res = NextResponse.json({ ok: true });
    res.cookies.set('uq_admin', adminCookie(), cookieOpts);
    return res;
  }
  const name = String(b.name ?? '');
  const s = await loadState();
  const everyone = everyoneOf(s.control);
  if (!everyone.includes(name)) return NextResponse.json({ error: 'Pick your name' }, { status: 400 });
  if (name === GROOM && String(b.pin ?? '') !== GROOM_PIN()) return NextResponse.json({ error: 'Wrong groom PIN' }, { status: 401 });
  const colour = COLOURS.includes(b.colour) ? b.colour : COLOURS[everyone.indexOf(name) % COLOURS.length];
  // Keep a selfie from before (a rename, or rejoining on a new phone).
  await setPlayer({ ...s.players[name], name, colour, joinedAt: s.players[name]?.joinedAt ?? Date.now() });
  const res = NextResponse.json({ ok: true });
  res.cookies.set('uq_who', whoCookie(name), cookieOpts);
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete('uq_who');
  return res;
}
