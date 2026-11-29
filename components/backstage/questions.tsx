'use client';
import { GROOM } from '@/lib/types';
import { PARTY } from '@/party.config';
import { useCallback, useEffect, useState } from 'react';
import { post, ROMAN, ROUND_NAMES } from '@/lib/client';
import { CLAUDE_BRIEF } from '@/lib/briefs';
import type { Content, Letter, R4Content } from '@/lib/types';

type Toast = (m: string) => void;
type SetupData = { content: Partial<Content>; editable: number[]; shown: Record<string, number>; fromRepo: boolean[]; warnings: { memory: boolean; defaultSecrets: boolean } };
const OWNER: Record<number, string> = { 1: PARTY.host, 2: PARTY.host, 3: PARTY.setters[3] ?? PARTY.host, 4: PARTY.setters[4] ?? PARTY.host };
const inputStyle: React.CSSProperties = { width: '100%', minHeight: 46, borderRadius: 10, border: 0, padding: '10px 12px', background: 'var(--deep)', color: 'var(--cream)', fontSize: 16 };

/** Generic list editing helpers */
function useList<T>(initial: T[]) {
  const [items, setItems] = useState<T[]>(initial);
  const [dirty, setDirty] = useState(false);
  const set = (fn: (xs: T[]) => T[]) => { setItems(fn); setDirty(true); };
  return {
    items, dirty, setDirty,
    edit: (i: number, patch: Partial<T>) => set((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x))),
    move: (i: number, d: number) => set((xs) => { const j = i + d; if (j < 0 || j >= xs.length) return xs; const n = [...xs]; [n[i], n[j]] = [n[j], n[i]]; return n; }),
    remove: (i: number) => set((xs) => xs.filter((_, j) => j !== i)),
    add: (x: T) => set((xs) => [...xs, x]),
    replace: (xs: T[]) => set(() => xs),
  };
}

/** Which rows are frozen: the first `shown` items that are in play. */
function lockedFlags<T extends { spare?: boolean }>(items: T[], shown: number) {
  let k = 0;
  return items.map((x) => (x.spare ? false : k++ < shown));
}

function RowTools({ i, n, locked, list }: { i: number; n: number; locked: boolean; list: { move: (i: number, d: number) => void; remove: (i: number) => void } }) {
  return (
    <span style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
      <button type="button" className="btn btn-dark btn-sm" style={{ width: 38, height: 38 }} disabled={locked || i === 0} onClick={() => list.move(i, -1)} aria-label="Move up">↑</button>
      <button type="button" className="btn btn-dark btn-sm" style={{ width: 38, height: 38 }} disabled={locked || i === n - 1} onClick={() => list.move(i, 1)} aria-label="Move down">↓</button>
      <button type="button" className="btn btn-dark btn-sm" style={{ width: 38, height: 38, color: 'var(--salmon)' }} disabled={locked} onClick={() => list.remove(i)} aria-label="Delete">✕</button>
    </span>
  );
}

function SaveBar({ dirty, onSave, busy, label }: { dirty: boolean; onSave: () => void; busy: boolean; label: string }) {
  if (!dirty) return null;
  return (
    <button className="btn btn-coral btn-sm" style={{ position: 'sticky', bottom: 12, zIndex: 5 }} disabled={!dirty || busy} onClick={onSave}>
      {dirty ? label : 'All saved'}
    </button>
  );
}

function PasteFromClaude({ round, onImport, toast }: { round: 1 | 2 | 3; onImport: (v: unknown) => void; toast: Toast }) {
  const [text, setText] = useState('');
  return (
    <details style={{ background: 'var(--deep)', borderRadius: 12, padding: 12 }}>
      <summary style={{ fontWeight: 800, fontSize: 15 }}>Write them with Claude</summary>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
        <span className="muted" style={{ fontSize: 14 }}>Copy the brief into Claude with your ideas and inside jokes, then paste what it sends back here. It replaces the list below (nothing is saved until you hit Save).</span>
        <button type="button" className="btn btn-gold btn-sm" onClick={async () => { await navigator.clipboard.writeText(CLAUDE_BRIEF[round]); toast('Brief copied'); }}>Copy the brief</button>
        <textarea className="json" style={{ minHeight: 120 }} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste Claude's reply" aria-label="Paste Claude's reply" />
        <button type="button" className="btn btn-dark btn-sm" disabled={!text.trim()} onClick={() => {
          const m = text.replace(/[“”]/g, '"').match(/\{[\s\S]*\}/);
          try { onImport(JSON.parse(m ? m[0] : text)); setText(''); toast('Loaded. Check it, then Save.'); } catch { toast('Couldn’t read that. Ask Claude for only the JSON.'); }
        }}>Load it</button>
      </div>
    </details>
  );
}

function RoundCard({ round, data, children, onReset }: { round: number; data: SetupData; children: React.ReactNode; onReset: () => void }) {
  const shown = data.shown[round] ?? 0;
  const spoiler = round >= 3 && data.editable.length > 1; // laptop admin sees all: hide answers behind a tap
  return (
    <details className="section" open={!spoiler}>
      <summary style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <span>
          <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--marigold)' }}>Round {ROMAN[round]} · {OWNER[round]}&apos;s</span>
          <span style={{ display: 'block', fontSize: 22, fontWeight: 800 }}>{ROUND_NAMES[round]}</span>
        </span>
        <span style={{ fontSize: 12, fontWeight: 800, color: shown >= 999 ? 'var(--muted)' : shown ? 'var(--marigold)' : 'var(--mint)' }}>{shown >= 999 ? 'played' : shown ? 'live now' : 'not started'}</span>
      </summary>
      {spoiler && <div className="warn">Has answers. Only open if you&apos;re not playing this round.</div>}
      {shown > 0 && shown < 999 && <div className="warn" style={{ boxShadow: 'inset 0 0 0 2px var(--marigold)', background: 'rgba(255,182,39,0.12)' }}>This round is live. Anything already on screen is locked; everything after it can still change, and nobody will notice.</div>}
      {children}
      {!data.fromRepo[round - 1] && shown === 0 && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={onReset}>Undo all edits (back to the repo version)</button>
      )}
    </details>
  );
}

/* ── Round I: prompts ── */
function R1Editor({ data, reload, toast }: { data: SetupData; reload: () => void; toast: Toast }) {
  const list = useList(data.content.r1!.prompts.map((p) => ({ ...p })));
  const [busy, setBusy] = useState(false);
  const locked = lockedFlags(list.items, data.shown[1] ?? 0);
  const save = async () => { setBusy(true); try { await post('/api/setup', { round: 1, content: { prompts: list.items } }); list.setDirty(false); toast('Saved'); reload(); } catch (e) { toast((e as Error).message); } setBusy(false); };
  const inPlay = list.items.filter((p) => !p.spare).length;
  return (
    <>
      <span className="muted" style={{ fontSize: 14 }}>{inPlay} in play · {list.items.length - inPlay} spare. Spares are kept in reserve: flip one to <b>In play</b> to use it.</span>
      {list.items.map((p, i) => (
        <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12, borderRadius: 12, background: 'rgba(255,243,220,0.04)', opacity: p.spare ? 0.65 : 1 }}>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input style={inputStyle} value={p.prompt} disabled={locked[i]} maxLength={160} onChange={(e) => list.edit(i, { prompt: e.target.value })} aria-label={`Prompt ${i + 1}`} />
          </div>
          <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
            {locked[i] ? <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--muted)' }}>Already shown</span> : (
              <button type="button" onClick={() => list.edit(i, { spare: !p.spare })} style={{ border: 0, height: 34, padding: '0 12px', borderRadius: 999, fontWeight: 800, fontSize: 13, background: p.spare ? 'var(--deep)' : 'var(--green)', color: p.spare ? 'var(--muted)' : '#fff' }}>
                {p.spare ? 'Spare' : 'In play'}
              </button>
            )}
            <RowTools i={i} n={list.items.length} locked={locked[i]} list={list} />
          </div>
        </div>
      ))}
      <button type="button" className="btn btn-dark btn-sm" onClick={() => list.add({ prompt: `${GROOM}’s top 6 `, spare: false })}>+ Add a prompt</button>
      <PasteFromClaude round={1} toast={toast} onImport={(v) => list.replace(((v as { prompts?: { prompt: string }[] }).prompts ?? []).map((p) => ({ prompt: p.prompt })))} />
      <SaveBar dirty={list.dirty} busy={busy} onSave={save} label="Save round I" />
    </>
  );
}

/* ── Round II: number questions ── */
function R2Editor({ data, reload, toast }: { data: SetupData; reload: () => void; toast: Toast }) {
  const list = useList(data.content.r2!.questions.map((q) => ({ ...q })));
  const [busy, setBusy] = useState(false);
  const locked = lockedFlags(list.items, data.shown[2] ?? 0);
  const save = async () => {
    setBusy(true);
    try {
      const questions = list.items.map((q) => ({ question: q.question, ...(q.prefix ? { prefix: q.prefix } : {}), ...(q.unit ? { unit: q.unit } : {}), ...(q.spare ? { spare: true } : {}), ...(q.decimal ? { decimal: true } : {}), ...(q.max ? { max: q.max } : {}) }));
      await post('/api/setup', { round: 2, content: { questions } }); list.setDirty(false); toast('Saved'); reload();
    } catch (e) { toast((e as Error).message); }
    setBusy(false);
  };
  return (
    <>
      <span className="muted" style={{ fontSize: 14 }}>{GROOM} types the real number live. Add “₹” in front or a unit like “km” after if it helps.</span>
      {list.items.map((q, i) => (
        <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12, borderRadius: 12, background: 'rgba(255,243,220,0.04)', opacity: q.spare ? 0.65 : 1 }}>
          <textarea style={{ ...inputStyle, minHeight: 64, resize: 'vertical' }} value={q.question} disabled={locked[i]} maxLength={220} onChange={(e) => list.edit(i, { question: e.target.value })} aria-label={`Question ${i + 1}`} />
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input style={{ ...inputStyle, width: 70 }} placeholder="₹" value={q.prefix ?? ''} maxLength={4} disabled={locked[i]} onChange={(e) => list.edit(i, { prefix: e.target.value })} aria-label="Before the number" />
            <input style={{ ...inputStyle, width: 100 }} placeholder="unit" value={q.unit ?? ''} maxLength={16} disabled={locked[i]} onChange={(e) => list.edit(i, { unit: e.target.value })} aria-label="Unit after the number" />
            <input style={{ ...inputStyle, width: 76 }} placeholder="max" inputMode="decimal" value={q.max ?? ''} disabled={locked[i]} onChange={(e) => list.edit(i, { max: e.target.value === '' ? undefined : Number(e.target.value) || undefined })} aria-label="Highest possible answer" />
            <span style={{ flexGrow: 1 }} />
            <RowTools i={i} n={list.items.length} locked={locked[i]} list={list} />
          </div>
          {!locked[i] && (
            <span className="row">
              <button type="button" onClick={() => list.edit(i, { spare: !q.spare })} style={{ border: 0, height: 32, padding: '0 12px', borderRadius: 999, fontWeight: 800, fontSize: 13, background: q.spare ? 'var(--deep)' : 'var(--green)', color: q.spare ? 'var(--muted)' : '#fff' }}>{q.spare ? 'Spare' : 'In play'}</button>
              <button type="button" onClick={() => list.edit(i, { decimal: !q.decimal })} style={{ border: 0, height: 32, padding: '0 12px', borderRadius: 999, fontWeight: 800, fontSize: 13, background: q.decimal ? 'var(--marigold)' : 'var(--deep)', color: q.decimal ? 'var(--night)' : 'var(--muted)' }}>{q.decimal ? 'Decimals on (8.47)' : 'Whole numbers'}</button>
            </span>
          )}
        </div>
      ))}
      <button type="button" className="btn btn-dark btn-sm" onClick={() => list.add({ question: 'How many ' })}>+ Add a question</button>
      <PasteFromClaude round={2} toast={toast} onImport={(v) => list.replace(((v as { questions?: { question: string; prefix?: string; unit?: string }[] }).questions ?? []).map((q) => ({ question: q.question, prefix: q.prefix, unit: q.unit })))} />
      <SaveBar dirty={list.dirty} busy={busy} onSave={save} label="Save round II" />
    </>
  );
}

/* ── Round III: KBC ── */
type R3Q = { question: string; options: string[]; answer: Letter };
function R3Editor({ data, reload, toast }: { data: SetupData; reload: () => void; toast: Toast }) {
  const list = useList<R3Q>(data.content.r3!.questions.map((q) => ({ ...q, options: [...q.options] })));
  const [busy, setBusy] = useState(false);
  const shown = data.shown[3] ?? 0;
  const save = async () => { setBusy(true); try { await post('/api/setup', { round: 3, content: { questions: list.items } }); list.setDirty(false); toast('Saved'); reload(); } catch (e) { toast((e as Error).message); } setBusy(false); };
  return (
    <>
      <span className="muted" style={{ fontSize: 14 }}>Easy first, brutal last. Tap the letter of the right answer. Points climb 1 → 50 with safe levels after Q5 and Q8.</span>
      {list.items.map((q, i) => {
        const locked = i < shown;
        return (
          <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12, borderRadius: 12, background: 'rgba(255,243,220,0.04)' }}>
            <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
              <span className="display" style={{ color: 'var(--gold)', fontSize: 20 }}>Q{i + 1}</span>
              {locked ? <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--muted)' }}>Already shown</span> : <RowTools i={i} n={list.items.length} locked={false} list={list} />}
            </div>
            <textarea style={{ ...inputStyle, minHeight: 60, resize: 'vertical' }} value={q.question} disabled={locked} maxLength={220} onChange={(e) => list.edit(i, { question: e.target.value })} aria-label={`Question ${i + 1}`} />
            {(['A', 'B', 'C', 'D'] as Letter[]).map((l, k) => (
              <div key={l} className="row" style={{ flexWrap: 'nowrap' }}>
                <button type="button" disabled={locked} onClick={() => list.edit(i, { answer: l })} aria-pressed={q.answer === l} aria-label={`Mark ${l} correct`} style={{ width: 44, height: 44, flexShrink: 0, border: 0, borderRadius: 10, fontWeight: 900, fontSize: 17, background: q.answer === l ? 'var(--green)' : 'var(--deep)', color: q.answer === l ? '#fff' : 'var(--gold)' }}>{q.answer === l ? '✓' : l}</button>
                <input style={inputStyle} value={q.options[k] ?? ''} maxLength={70} disabled={locked} placeholder={`Option ${l}`} onChange={(e) => { const o = [...q.options]; o[k] = e.target.value; list.edit(i, { options: o }); }} aria-label={`Option ${l}`} />
              </div>
            ))}
          </div>
        );
      })}
      <button type="button" className="btn btn-dark btn-sm" onClick={() => list.add({ question: '', options: ['', '', '', ''], answer: 'A' })}>+ Add a question</button>
      <PasteFromClaude round={3} toast={toast} onImport={(v) => list.replace(((v as { questions?: R3Q[] }).questions ?? []).map((q) => ({ question: q.question, options: [...(q.options ?? [])].slice(0, 4), answer: q.answer })))} />
      <SaveBar dirty={list.dirty} busy={busy} onSave={save} label="Save round III" />
    </>
  );
}

/* ── Round IV: photos ── */
type Photo = R4Content['photos'][number];
async function shrink(file: File, keepAlpha: boolean): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    if (keepAlpha) { const w = c.toDataURL('image/webp', 0.85); return w.startsWith('data:image/webp') ? w : c.toDataURL('image/png'); }
    return c.toDataURL('image/jpeg', 0.82);
  } finally { URL.revokeObjectURL(url); }
}
function R4Editor({ data, reload, toast }: { data: SetupData; reload: () => void; toast: Toast }) {
  const list = useList<Photo>(data.content.r4!.photos.map((p) => ({ ...p })));
  const [cutouts, setCutouts] = useState(false);
  const [uploading, setUploading] = useState(0);
  const shown = data.shown[4] ?? 0;
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(files.length);
    for (const f of Array.from(files)) {
      try { const { id } = await post('/api/photo', { dataUrl: await shrink(f, cutouts) }); list.add({ id, age: -1, caption: '', cutout: cutouts }); } catch (e) { toast(`${f.name}: ${(e as Error).message}`); }
      setUploading((n) => n - 1);
    }
  };
  const save = async () => {
    if (list.items.some((p) => p.age < 1980 || p.age > 2030)) return toast('Every photo needs a year (1980–2030)');
    try {
      await post('/api/setup', { round: 4, content: { photos: list.items.map((p) => ({ id: p.id, age: p.age, ...(p.caption ? { caption: p.caption } : {}), ...(p.cutout ? { cutout: true } : {}) })) } });
      list.setDirty(false); toast('Saved'); reload();
    } catch (e) { toast((e as Error).message); }
  };
  return (
    <>
      <span className="muted" style={{ fontSize: 14 }}>8 to 12 photos from different years. Each starts blurred on the TV; the quizmaster sharpens it with clues, then reveals it.</span>
      <label className="row" style={{ fontSize: 14, flexWrap: 'nowrap' }}>
        <input type="checkbox" checked={cutouts} onChange={(e) => setCutouts(e.target.checked)} /> Background removed? Then they show as a true black silhouette.
      </label>
      <label className="btn btn-gold btn-sm">
        {uploading ? `Uploading ${uploading}…` : '+ Add photos'}
        <input type="file" accept="image/*" multiple className="sr" onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
      </label>
      {list.items.map((p, i) => {
        const locked = i < shown;
        return (
          <div key={p.id} className="row" style={{ background: 'rgba(255,243,220,0.04)', borderRadius: 12, padding: 10, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/photo/${p.id}`} alt="" style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: 10, flexShrink: 0 }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexGrow: 1, minWidth: 0 }}>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input type="number" inputMode="numeric" min={1980} max={2030} placeholder="Year" disabled={locked} value={p.age < 0 ? '' : p.age} onChange={(e) => list.edit(i, { age: e.target.value === '' ? -1 : Number(e.target.value) })} style={{ ...inputStyle, width: 84, background: 'var(--cream)', color: 'var(--night)', fontWeight: 800 }} aria-label={`Year of photo ${i + 1}`} />
                <span className="muted" style={{ fontSize: 13 }}>year taken</span>
              </div>
              <input style={inputStyle} placeholder="Caption for the reveal (optional)" maxLength={60} disabled={locked} value={p.caption ?? ''} onChange={(e) => list.edit(i, { caption: e.target.value })} aria-label="Caption" />
            </div>
            {!locked && <span style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <button type="button" className="btn btn-dark btn-sm" style={{ width: 38, height: 32 }} onClick={() => list.move(i, -1)} aria-label="Move up">↑</button>
              <button type="button" className="btn btn-dark btn-sm" style={{ width: 38, height: 32 }} onClick={() => list.move(i, 1)} aria-label="Move down">↓</button>
              <button type="button" className="btn btn-dark btn-sm" style={{ width: 38, height: 32, color: 'var(--salmon)' }} onClick={() => list.remove(i)} aria-label="Remove">✕</button>
            </span>}
          </div>
        );
      })}
      <SaveBar dirty={list.dirty} busy={!!uploading} onSave={save} label="Save round IV" />
    </>
  );
}

export function QuestionsPanel({ toast }: { toast: Toast }) {
  const [data, setData] = useState<SetupData | null>(null);
  const [nonce, setNonce] = useState(0);
  const load = useCallback(async () => {
    const r = await fetch('/api/setup', { cache: 'no-store' });
    if (r.ok) { setData(await r.json()); setNonce((n) => n + 1); }
  }, []);
  useEffect(() => { load(); }, [load]);
  if (!data) return <span className="muted">Loading…</span>;
  const resetRound = async (r: number) => { try { await post(`/api/setup?round=${r}`, {}, 'DELETE'); toast('Back to the repo version'); load(); } catch (e) { toast((e as Error).message); } };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {data.warnings.memory && <div className="warn">No database connected, so edits vanish when the server restarts. On Vercel, add Upstash Redis from the Storage tab.</div>}
      {data.warnings.defaultSecrets && data.editable.length > 1 && <div className="warn">Using the default admin password and groom PIN. Set ADMIN_PASSWORD and GROOM_PIN in Vercel before the party.</div>}
      {data.editable.includes(1) && <RoundCard round={1} data={data} onReset={() => resetRound(1)}><R1Editor key={nonce} data={data} reload={load} toast={toast} /></RoundCard>}
      {data.editable.includes(2) && <RoundCard round={2} data={data} onReset={() => resetRound(2)}><R2Editor key={nonce} data={data} reload={load} toast={toast} /></RoundCard>}
      {data.editable.includes(3) && <RoundCard round={3} data={data} onReset={() => resetRound(3)}><R3Editor key={nonce} data={data} reload={load} toast={toast} /></RoundCard>}
      {data.editable.includes(4) && <RoundCard round={4} data={data} onReset={() => resetRound(4)}><R4Editor key={nonce} data={data} reload={load} toast={toast} /></RoundCard>}
    </div>
  );
}
