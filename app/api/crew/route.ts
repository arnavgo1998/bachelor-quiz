import { PARTY } from '@/party.config';
import { NextRequest } from 'next/server';
import { crewToken, identify } from '@/lib/auth';
import { CREW, CrewName } from '@/lib/types';

/** Personal links for the four crew members. Only ${PARTY.host} / the laptop admin can see them. */
export async function GET(req: NextRequest) {
  const id = identify(req);
  if (!id.isSuper && id.crew !== PARTY.host) return Response.json({ error: `Only ${PARTY.host} can share crew links` }, { status: 403 });
  const origin = req.nextUrl.origin;
  return Response.json({
    links: (Object.keys(CREW) as CrewName[]).map((name) => ({ name, role: CREW[name], url: `${origin}/c/${crewToken(name)}` })),
  });
}
