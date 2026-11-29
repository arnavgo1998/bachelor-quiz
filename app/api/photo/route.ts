import { NextRequest } from 'next/server';
import { randomBytes } from 'node:crypto';
import { editableRounds, identify } from '@/lib/auth';
import { deletePhoto, savePhoto } from '@/lib/store';

/** Photos arrive already shrunk in the browser (~1280px), so they fit comfortably in Redis. */
export async function POST(req: NextRequest) {
  if (!editableRounds(identify(req)).includes(4)) return Response.json({ error: 'Only the round IV setter can do that' }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const dataUrl = String(b.dataUrl ?? '');
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(dataUrl)) return Response.json({ error: 'Not an image' }, { status: 400 });
  if (dataUrl.length > 950_000) return Response.json({ error: 'Photo too big even after shrinking. Try another.' }, { status: 413 });
  const id = randomBytes(8).toString('hex');
  await savePhoto(id, dataUrl);
  return Response.json({ id });
}

export async function DELETE(req: NextRequest) {
  if (!editableRounds(identify(req)).includes(4)) return Response.json({ error: 'Only the round IV setter can do that' }, { status: 403 });
  const id = req.nextUrl.searchParams.get('id') ?? '';
  if (/^[a-z0-9]{6,24}$/.test(id)) await deletePhoto(id);
  return Response.json({ ok: true });
}
