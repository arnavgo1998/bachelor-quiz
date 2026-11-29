import { NextRequest } from 'next/server';
import { editableRounds, identify, usingDefaultSecrets } from '@/lib/auth';
import { SCHEMAS } from '@/lib/schema';
import { clearRoundContent, loadState, saveRoundContent, usingMemory } from '@/lib/store';
import type { Content, Control, GameState } from '@/lib/types';

const deny = (msg = 'Backstage access needed') => Response.json({ error: msg }, { status: 403 });
type Round = 1 | 2 | 3 | 4;
const KEY = { 1: 'r1', 2: 'r2', 3: 'r3', 4: 'r4' } as const;

/** How many of a round's (active) questions have already been on screen. Infinity = round finished. */
function shownCount(c: Control, r: Round): number {
  if (c.stage === 'lobby') return 0;
  if (c.round > r) return Infinity;
  if (c.round < r) return 0;
  if (c.stage === 'scores' || c.stage === 'final') return Infinity;
  if (c.stage === 'question' || c.stage === 'reveal') return c.q + 1;
  return 0;
}

const active = (r: Round, v: unknown): unknown[] => {
  const x = v as Record<string, { spare?: boolean }[]>;
  const list = r === 1 ? x.prompts : r === 2 ? x.questions : r === 3 ? x.questions : x.photos;
  return (list ?? []).filter((i) => !i.spare);
};

/** The host plays rounds I & II, so the groom’s optional pre-filled answers are never sent to him. */
function hideGroomAnswers(content: Content): Content {
  return {
    ...content,
    r1: { prompts: content.r1.prompts.map(({ answers: _a, ...p }) => p) },
    r2: { questions: content.r2.questions.map(({ answer: _a, ...q }) => q) },
  };
}
function keepGroomAnswers(r: Round, next: Record<string, unknown[]>, s: GameState) {
  if (r === 1) for (const p of next.prompts as { prompt: string; answers?: string[] }[]) p.answers ??= s.contentFull.r1.prompts.find((o) => o.prompt === p.prompt)?.answers;
  if (r === 2) for (const q of next.questions as { question: string; answer?: number }[]) q.answer ??= s.contentFull.r2.questions.find((o) => o.question === q.question)?.answer;
}

export async function GET(req: NextRequest) {
  const id = identify(req);
  const rounds = editableRounds(id);
  if (!rounds.length) return deny();
  const s = await loadState();
  const visible = id.isSuper ? s.contentFull : hideGroomAnswers(s.contentFull);
  const content: Partial<Content> = {};
  for (const r of rounds) (content as Record<string, unknown>)[KEY[r as Round]] = visible[KEY[r as Round]];
  return Response.json({
    content,
    editable: rounds,
    shown: Object.fromEntries(rounds.map((r) => [r, Math.min(999, shownCount(s.control, r as Round))])),
    fromRepo: s.fromRepo,
    warnings: { memory: usingMemory(), defaultSecrets: usingDefaultSecrets() },
  });
}

export async function POST(req: NextRequest) {
  const id = identify(req);
  const b = await req.json().catch(() => ({}));
  const r = Number(b.round) as Round;
  if (!editableRounds(id).includes(r)) return deny('That round belongs to someone else');
  const parsed = SCHEMAS[r]?.safeParse(b.content);
  if (!parsed?.success) {
    const msg = parsed?.error.issues.slice(0, 4).map((i) => `${i.path.join('.') || 'root'}: ${i.message}`).join('\n') ?? 'Bad round';
    return Response.json({ error: msg }, { status: 400 });
  }
  const s = await loadState();
  const next = parsed.data as unknown as Record<string, unknown[]>;
  if (!id.isSuper) keepGroomAnswers(r, next, s);

  // Questions already on screen are frozen, so scores and answers can't shift under people.
  const shown = shownCount(s.control, r);
  if (shown === Infinity) return Response.json({ error: 'This round has been played already. Use score fixes instead.' }, { status: 409 });
  if (shown > 0) {
    const before = active(r, s.contentFull[KEY[r]]).slice(0, shown);
    const after = active(r, next).slice(0, shown);
    if (JSON.stringify(before) !== JSON.stringify(after))
      return Response.json({ error: `The first ${shown} ${shown === 1 ? 'question has' : 'questions have'} already been shown. You can change the ones after.` }, { status: 409 });
  }
  await saveRoundContent(r, next);
  return Response.json({ ok: true });
}

/** Throw away Backstage edits for a round and go back to content/rounds.json from the repo. */
export async function DELETE(req: NextRequest) {
  const id = identify(req);
  const r = Number(req.nextUrl.searchParams.get('round')) as Round;
  if (!editableRounds(id).includes(r)) return deny('That round belongs to someone else');
  const s = await loadState();
  if (shownCount(s.control, r) > 0) return Response.json({ error: 'Round already started' }, { status: 409 });
  await clearRoundContent(r);
  return Response.json({ ok: true });
}
