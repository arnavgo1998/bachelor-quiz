'use client';
import { useEffect, useState } from 'react';
import { buzz } from '@/lib/selfie';
import { Avatar } from '../ui';
import { PhoneProps, PhoneTop } from './common';

function Topic({ domain, low, high }: { domain: string; low: string; high: string }) {
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.12em', color: 'var(--marigold)' }}>THE TOPIC</span>
      <span style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.1 }}>{domain}</span>
      <span className="muted" style={{ fontSize: 14 }}>1 = {low} · 100 = {high}</span>
    </div>
  );
}

export function R6Phone({ view, act, busy }: PhoneProps) {
  const r6 = view.r6!;
  const inDen = r6.den === view.me;
  const [val, setVal] = useState(50);
  useEffect(() => { setVal(r6.guess ?? 50); }, [view.q, r6.guess]);
  const set = (n: number) => setVal(Math.max(1, Math.min(100, Math.round(n))));
  const top = <PhoneTop view={view} label={`VI · The Den · Turn ${view.q + 1}`} />;

  if (r6.revealed) {
    return (
      <>
        {top}
        <Topic domain={r6.domain} low={r6.low} high={r6.high} />
        <div className="center-stack">
          <span className="kicker">The number was</span>
          <span className="display" style={{ fontSize: 96, color: 'var(--marigold)', lineHeight: 1 }}>{r6.number}</span>
          <div className="card" style={{ width: '100%', fontSize: 20, fontWeight: 800 }}>
            {r6.guess === null ? `${inDen ? 'You' : r6.den} didn’t guess.` : `${inDen ? 'You' : r6.den} said ${r6.guess}: ${r6.pts ? `+${r6.pts}` : 'no points'}`}
          </div>
        </div>
      </>
    );
  }

  if (!inDen) {
    return (
      <>
        {top}
        <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 800, color: 'var(--marigold)' }}>
          <Avatar view={view} name={r6.den} size={32} /> {r6.den} is in the den
        </span>
        <div className="center-stack" style={{ flexGrow: 0, gap: 4 }}>
          <span className="kicker">Secret number</span>
          <span className="display" style={{ fontSize: 120, lineHeight: 1, color: 'var(--marigold)' }}>{r6.number}</span>
        </div>
        <Topic domain={r6.domain} low={r6.low} high={r6.high} />
        <div className="card-gold" style={{ fontWeight: 800 }}>Give {r6.den} one hint out loud, in this topic, that feels like {r6.number}. Don&apos;t say the number. Hide your screen!</div>
        <span className="muted" style={{ textAlign: 'center', marginTop: 'auto' }}>{r6.locked ? `${r6.den} has locked a guess.` : `${r6.den} is listening…`}</span>
      </>
    );
  }

  return (
    <>
      {top}
      <div className="card-gold" style={{ fontWeight: 800 }}>You&apos;re in the den. Listen to everyone&apos;s hints, then guess the number.</div>
      <Topic domain={r6.domain} low={r6.low} high={r6.high} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button className="step" type="button" aria-label="Minus one" onClick={() => set(val - 1)}>−</button>
        <span className="display" style={{ fontSize: 96, lineHeight: 1, color: 'var(--marigold)' }}>{val}</span>
        <button className="step" type="button" aria-label="Plus one" onClick={() => set(val + 1)}>+</button>
      </div>
      <input type="range" min={1} max={100} step={1} value={val} onChange={(e) => set(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--marigold)' }} aria-label="Your guess" />
      <span className="mono muted" style={{ textAlign: 'center', fontSize: 13 }}>Exact +5 · within 3 +4 · 7 +3 · 12 +2 · 20 +1</span>
      <button className="btn btn-coral" style={{ marginTop: 'auto' }} disabled={busy} onClick={async () => { if (await act('r6Guess', { value: val })) buzz(); }}>
        {r6.guess === null ? `Lock in ${val}` : r6.guess === val ? `Locked: ${val}` : `Change to ${val}`}
      </button>
    </>
  );
}
