'use client';
import { GROOM } from '@/lib/types';
import { useEffect, useState } from 'react';
import { MicIcon } from '../ui';
import { buzz } from '@/lib/selfie';
import { PhoneProps, PhoneTop } from './common';

export function R4Phone({ view, act, busy }: PhoneProps) {
  const r4 = view.r4!;
  const playing = r4.participants.includes(view.me ?? '');
  const [age, setAge] = useState(2018);
  useEffect(() => { setAge(r4.myGuess ?? 2018); }, [view.q, r4.myGuess]);
  const set = (a: number) => setAge(Math.max(1980, Math.min(2030, a)));

  if (!playing) {
    return (
      <>
        <PhoneTop view={view} />
        <div className="center-stack">
          <MicIcon size={64} color="var(--poke-yellow)" />
          <h1 className="display" style={{ fontSize: 36 }}>You&apos;re the quizmaster</h1>
          <p className="muted" style={{ fontSize: 17 }}>Run it from the host controls. Use the clue button to sharpen the photo.</p>
        </div>
      </>
    );
  }

  const header = (
    <div className="burst-phone" style={{ margin: '-18px -18px 0', height: 200, position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--poke-blue)' }}>
      <span className="mono" style={{ position: 'absolute', left: 16, top: 14, fontSize: 12, letterSpacing: '0.16em', color: '#fff', background: 'rgba(10,26,58,0.75)', padding: '5px 9px', borderRadius: 6 }}>
        IV · PHOTO {view.q + 1}/{view.total}
      </span>
      <div style={{ transform: 'rotate(-5deg)', textAlign: 'center', marginTop: 14 }}>
        <div className="toon" style={{ fontSize: 32, lineHeight: 1, WebkitTextStroke: '6px var(--poke-ink)' }}>When&apos;s That</div>
        <div className="toon" style={{ fontSize: 58, lineHeight: 0.95, WebkitTextStroke: '6px var(--poke-ink)' }}>{GROOM}?!</div>
      </div>
    </div>
  );

  if (r4.revealed && r4.age !== null) {
    const mine = r4.guesses?.find((g) => g.name === view.me);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, flexGrow: 1, background: '#0a1a3a', margin: -18, padding: 18 }}>
        {header}
        <div className="center-stack">
          <span className="kicker" style={{ color: 'var(--poke-yellow)' }}>Taken in</span>
          <span className="toon" style={{ fontSize: 96, lineHeight: 0.9 }}>{r4.age}</span>
          <div className="card" style={{ width: '100%', fontSize: 20, fontWeight: 800 }}>
            {mine ? (mine.pts ? `You said ${mine.value}: +${mine.pts}` : `You said ${mine.value}. No points.`) : 'You didn’t lock in.'}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, flexGrow: 1, background: '#0a1a3a', margin: -18, padding: 18, minHeight: '100dvh' }}>
      {header}
      <span style={{ fontSize: 18, fontWeight: 700, textAlign: 'center' }}>Look at the TV. What year is it?</span>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button className="step" type="button" aria-label="One year earlier" onClick={() => set(age - 1)}>−</button>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <span style={{ fontFamily: 'var(--toon)', fontSize: 84, lineHeight: 0.9 }}>{age}</span>
          <span className="mono" style={{ fontSize: 14, color: '#a9b8d6' }}>year</span>
        </div>
        <button className="step" type="button" aria-label="One year later" onClick={() => set(age + 1)}>+</button>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        {[2000, 2005, 2010, 2014, 2017, 2020, 2022, 2024].map((n) => (
          <button key={n} type="button" className="mono" onClick={() => set(n)} style={{ height: 44, minWidth: 56, padding: '0 12px', border: 0, borderRadius: 999, fontSize: 16, background: n === age ? 'var(--poke-yellow)' : '#13284f', color: n === age ? 'var(--poke-deep)' : 'var(--cream)' }}>
            {n}
          </button>
        ))}
      </div>
      <div className="mono" style={{ display: 'flex', justifyContent: 'center', gap: 16, fontSize: 13, color: '#a9b8d6' }}>
        <span>Exact +3</span><span>±1 yr +2</span><span>±2 yrs +1</span>
      </div>
      <button
        className="btn"
        style={{ marginTop: 'auto', background: 'var(--poke-yellow)', color: 'var(--poke-deep)', boxShadow: '0 6px 0 #b38e00', fontFamily: 'var(--toon)', fontSize: 24, letterSpacing: '0.04em' }}
        disabled={busy}
        onClick={async () => { if (await act('r4Guess', { value: age })) buzz(); }}
      >
        {r4.myGuess === null ? `Lock in ${age}` : r4.myGuess === age ? `Locked: ${age}` : `Change to ${age}`}
      </button>
    </div>
  );
}
