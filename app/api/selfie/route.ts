import { NextRequest } from 'next/server';
import { randomBytes } from 'node:crypto';
import { identify } from '@/lib/auth';
import { deletePhoto, loadState, savePhoto, setPlayer } from '@/lib/store';

/** A player's face for the TV. Already cropped + shrunk to ~320px in the browser. */
export async function POST(req: NextRequest) {
  const id = identify(req);
  if (!id.name) return Response.json({ error: 'Join first' }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const dataUrl = String(b.dataUrl ?? '');
  if (!/^data:image\/(jpeg|webp|png);base64,/.test(dataUrl) || dataUrl.length > 200_000) return Response.json({ error: 'That photo didn’t work, try another' }, { status: 400 });
  const s = await loadState();
  const p = s.players[id.name];
  if (!p) return Response.json({ error: 'Join first' }, { status: 401 });
  const photo = randomBytes(8).toString('hex');
  await savePhoto(photo, dataUrl);
  if (p.photo) await deletePhoto(p.photo);
  await setPlayer({ ...p, photo });
  return Response.json({ photo });
}
