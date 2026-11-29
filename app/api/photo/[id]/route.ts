import { NextRequest } from 'next/server';
import { getPhoto } from '@/lib/store';

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[a-z0-9]{6,24}$/.test(id)) return new Response('Not found', { status: 404 });
  const dataUrl = await getPhoto(id);
  if (!dataUrl) return new Response('Not found', { status: 404 });
  const [meta, b64] = dataUrl.split(',');
  const type = meta.slice(5, meta.indexOf(';'));
  return new Response(Buffer.from(b64, 'base64'), {
    headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, immutable' },
  });
}
