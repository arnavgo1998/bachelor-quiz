'use client';
import { useEffect, useState } from 'react';
import { buzz } from '@/lib/selfie';
import { Avatar } from '../ui';
import { PhoneProps, PhoneTop } from './common';

const W = 300;
const R = 140;
const CX = W / 2;
const CY = 150;
const pt = (v: number, rad = R) => {
  const a = Math.PI * (1 - Math.max(0, Math.min(100, v)) / 100);
  return [CX + rad * Math.cos(a), CY - rad * Math.sin(a)] as const;
};
const wedge = (v: number, b: number) => {
  const [x1, y1] = pt(v - b);
  const [x2, y2] = pt(v + b);
  return `M ${CX} ${CY} L ${x1} ${y1} A ${R} ${R} 0 0 1 ${x2} ${y2} Z`;
};
const BANDS = [{ within: 19, fill: '#ffe3a3' }, { within: 14, fill: '#ffb627' }, { within: 9, fill: '#ff7a45' }, { within: 4, fill: '#c2261a' }];

/** Small dial: optional scoring target, optional needle. */
function Dial({ target, needle, onPick }: { target: number | null; needle: number | null; onPick?: (v: number) => void }) {
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!onPick) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * W - CX;
    const y = CY - ((e.clientY - box.top) / box.width) * W;
    const a = Math.atan2(Math.max(0, y), x);
    onPick(Math.round(100 * (1 - a / Math.PI)));
  };
  return (
    <svg
      viewBox={`0 0 ${W} ${CY + 8}`}
      style={{ width: '100%', touchAction: 'none', display: 'block' }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pick(e); }}
      onPointerMove={(e) => { if (e.buttons) pick(e); }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="meldp" x1="0" x2="1"><stop offset="0" stopColor="#ff5e3a" /><stop offset="0.5" stopColor="#8E3FB8" /><stop offset="1" stopColor="#2456B5" /></linearGradient>
      </defs>
      <path d={`M ${CX - R} ${CY} A ${R} ${R} 0 0 1 ${CX + R} ${CY} Z`} fill="url(#meldp)" opacity={target !== null ? 0.4 : 0.9} />
      {target !== null && BANDS.map((b) => <path key={b.within} d={wedge(target, b.within)} fill={b.fill} stroke="#0a1426" strokeWidth={1} />)}
      {needle !== null && (() => { const [x, y] = pt(needle, R - 6); return <line x1={CX} y1={CY} x2={x} y2={y} stroke="var(--cream)" strokeWidth={5} strokeLinecap="round" />; })()}
      <circle cx={CX} cy={CY} r={11} fill="var(--marigold)" stroke="#0a1426" strokeWidth={3} />
    </svg>
  );
}

function Ends({ left, right }: { left: string; right: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 15, fontWeight: 800 }}>
      <span style={{ padding: '6px 10px', borderRadius: 10, background: '#ff5e3a', color: '#fff', maxWidth: '48%' }}>← {left}</span>
      <span style={{ padding: '6px 10px', borderRadius: 10, background: '#2456B5', color: '#fff', maxWidth: '48%', textAlign: 'right' }}>{right} →</span>
    </div>
  );
}

export function R5Phone({ view, act, busy }: PhoneProps) {
  const r5 = view.r5!;
  const giving = r5.giver === view.me;
  const [val, setVal] = useState(50);
  const [clue, setClue] = useState('');
  useEffect(() => { setVal(r5.myGuess ?? 50); }, [view.q, r5.myGuess]);
  useEffect(() => { setClue(r5.clue ?? ''); }, [view.q, r5.clue]);
  const top = <PhoneTop view={view} label={`V · Mind Meld · Turn ${view.q + 1}`} />;

  if (r5.revealed) {
    const mine = r5.guesses?.find((g) => g.name === view.me);
    return (
      <>
        {top}
        <Ends left={r5.left} right={r5.right} />
        <Dial target={r5.target} needle={mine?.value ?? null} />
        <div className="card" style={{ fontSize: 20, fontWeight: 800, textAlign: 'center' }}>
          {giving ? `Your clue scored +${r5.giverPts ?? 0}` : mine ? (mine.pts ? `You said ${mine.value}: +${mine.pts}` : `You said ${mine.value}. No points.`) : 'You didn’t lock in.'}
        </div>
        <p className="muted" style={{ textAlign: 'center' }}>The answer was {r5.target}. Next turn coming up.</p>
      </>
    );
  }

  if (giving) {
    return (
      <>
        {top}
        <div className="card-gold" style={{ fontWeight: 800 }}>You&apos;re the clue giver. Don&apos;t show anyone your screen!</div>
        <Ends left={r5.left} right={r5.right} />
        <Dial target={r5.target} needle={null} />
        <span className="muted" style={{ fontSize: 14, textAlign: 'center', marginTop: -6 }}>The secret spot is the red bullseye. Give a clue that lands people there.</span>
        <input className="field" style={{ height: 56, fontSize: 20 }} maxLength={60} placeholder="Type your clue" value={clue} onChange={(e) => setClue(e.target.value)} />
        <button className="btn btn-coral" style={{ marginTop: 'auto' }} disabled={busy || !clue.trim() || clue.trim() === r5.clue} onClick={async () => { if (await act('r5Clue', { clue })) buzz(); }}>
          {r5.clue ? (clue.trim() === r5.clue ? 'Clue is on the TV' : 'Change the clue') : 'Put the clue on the TV'}
        </button>
        <span className="muted" style={{ fontSize: 13, textAlign: 'center' }}>{r5.locked.length} locked in so far</span>
      </>
    );
  }

  return (
    <>
      {top}
      <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 800, color: 'var(--marigold)' }}>
        <Avatar view={view} name={r5.giver} size={32} /> {r5.giver}&apos;s clue
      </span>
      <h1 style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.1, minHeight: 34 }}>{r5.clue ? `“${r5.clue}”` : <span className="pulse muted" style={{ fontSize: 20 }}>Waiting for the clue…</span>}</h1>
      <Ends left={r5.left} right={r5.right} />
      <Dial target={null} needle={val} onPick={setVal} />
      <input type="range" min={0} max={100} step={1} value={val} onChange={(e) => setVal(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--marigold)' }} aria-label="Where on the dial" />
      <span className="mono muted" style={{ textAlign: 'center', fontSize: 13 }}>Drag the dial or the slider · bullseye +4, then 3, 2, 1</span>
      <button className="btn btn-coral" style={{ marginTop: 'auto' }} disabled={busy} onClick={async () => { if (await act('r5Guess', { value: val })) buzz(); }}>
        {r5.myGuess === null ? 'Lock it in' : r5.myGuess === val ? 'Locked in' : 'Change my guess'}
      </button>
    </>
  );
}
