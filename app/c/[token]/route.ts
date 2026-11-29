import { NextRequest, NextResponse } from 'next/server';
import { cookieOpts, parseCrewToken, whoCookie } from '@/lib/auth';
import { loadState, setPlayer } from '@/lib/store';
import { everyoneOf } from '@/lib/roster';
import { COLOURS } from '@/lib/types';

/** Personal Backstage link. Tap once on your phone: you're logged in as yourself, with Backstage unlocked. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const name = parseCrewToken(token);
  if (!name) return NextResponse.redirect(new URL('/', req.url));
  const s = await loadState();
  if (!s.players[name]) await setPlayer({ name, colour: COLOURS[Math.max(0, everyoneOf(s.control).indexOf(name)) % COLOURS.length], joinedAt: Date.now() });
  const res = NextResponse.redirect(new URL('/backstage', req.url));
  res.cookies.set('uq_crew', token, { ...cookieOpts, maxAge: 60 * 60 * 24 * 30 });
  res.cookies.set('uq_who', whoCookie(name), cookieOpts);
  return res;
}
