import { createHmac, timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { PARTY } from '@/party.config';
import { CREW, CrewName, GROOM } from './types';

export const ADMIN_PASSWORD = () => process.env.ADMIN_PASSWORD || 'quizmaster';
export const GROOM_PIN = () => process.env.GROOM_PIN || '1234';
export const usingDefaultSecrets = () => !process.env.ADMIN_PASSWORD || !process.env.GROOM_PIN;

const sign = (v: string) => createHmac('sha256', 'uq|' + ADMIN_PASSWORD() + '|' + GROOM_PIN()).update(v).digest('base64url').slice(0, 22);
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const whoCookie = (name: string) => `${encodeURIComponent(name)}.${sign('who:' + name)}`;
export const adminCookie = () => sign('admin');

/** Personal Backstage link token: the name plus a signature, so links can't be guessed or edited. */
export const crewToken = (name: CrewName) => `${Buffer.from(name).toString('base64url')}.${sign('crew:' + name)}`;
export function parseCrewToken(t: string | undefined): CrewName | null {
  if (!t) return null;
  const i = t.indexOf('.');
  if (i < 1) return null;
  let n = '';
  try { n = Buffer.from(t.slice(0, i), 'base64url').toString(); } catch { return null; }
  return n in CREW && same(t.slice(i + 1), sign('crew:' + n)) ? (n as CrewName) : null;
}

export type Identity = {
  name: string | null;
  isGroom: boolean;
  /** may drive the show (password admin, the host, the round setters) */
  isAdmin: boolean;
  /** logged in with the admin password (laptop): can see and edit everything */
  isSuper: boolean;
  crew: CrewName | null;
};

/** Which rounds' questions this person may see and edit in Backstage. */
export function editableRounds(id: Identity): number[] {
  if (id.isSuper) return [1, 2, 3, 4];
  const role = id.crew ? CREW[id.crew] : null;
  // A round with no setter assigned falls to the host.
  if (role === 'host') return [1, 2, ...(PARTY.setters[3] ? [] : [3]), ...(PARTY.setters[4] ? [] : [4])];
  if (role === 'r3') return [3];
  if (role === 'r4') return [4];
  return [];
}

export function identify(req: NextRequest): Identity {
  let name: string | null = null;
  const who = req.cookies.get('uq_who')?.value;
  if (who) {
    const i = who.lastIndexOf('.');
    const n = decodeURIComponent(who.slice(0, i));
    // The signature proves we issued it. Whether that person is still in the game is checked against the roster by each action and view.
    if (n && same(who.slice(i + 1), sign('who:' + n))) name = n;
  }
  const a = req.cookies.get('uq_admin')?.value;
  const isSuper = !!a && same(a, adminCookie());
  const crew = parseCrewToken(req.cookies.get('uq_crew')?.value);
  return { name, isGroom: name === GROOM, isSuper, isAdmin: isSuper || (!!crew && crew !== GROOM), crew };
}

export const cookieOpts = { httpOnly: true, sameSite: 'lax' as const, path: '/', maxAge: 60 * 60 * 24 * 14, secure: process.env.NODE_ENV === 'production' };
