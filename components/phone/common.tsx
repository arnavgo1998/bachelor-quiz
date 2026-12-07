'use client';
import { useRef, useState } from 'react';
import { uploadSelfie } from '@/lib/selfie';
import { fmt, ROMAN, ROUND_NAMES, ROUND_RULES } from '@/lib/client';
import { GROOM } from '@/lib/types';
import type { View } from '@/lib/view';
import { Avatar, GlassIcon } from '../ui';

export type Act = (type: string, payload?: Record<string, unknown>) => Promise<boolean>;
export type PhoneProps = { view: View; act: Act; busy: boolean };

export function myScore(view: View) {
  const i = view.scores.rows.findIndex((r) => r.name === view.me);
  return i < 0 ? null : { rank: i + 1, total: view.scores.rows[i].total };
}

/** A hidden camera input: picks a photo, uploads it as this player's selfie, reports progress. */
function SelfieInput({ onState }: { onState: (s: 'idle' | 'busy' | 'error') => void }) {
  return (
    <input type="file" accept="image/*" capture="user" className="sr" aria-label="Change your selfie" onChange={async (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f) return;
      onState('busy');
      try { await uploadSelfie(f); onState('idle'); } catch { onState('error'); setTimeout(() => onState('idle'), 4000); }
    }} />
  );
}

/** The top bar on every phone screen. Tapping your face changes your selfie at any point in the game. */
export function PhoneTop({ view, label, dark }: { view: View; label?: string; dark?: boolean }) {
  const s = myScore(view);
  const [selfie, setSelfie] = useState<'idle' | 'busy' | 'error'>('idle');
  const ink = dark ? 'var(--night)' : 'var(--cream)';
  return (
    <div className="phone-top">
      <span style={{ display: 'flex', alignItems: 'baseline', gap: 8, minWidth: 0, color: ink }}>
        {view.stage !== 'lobby' && !label && <span className="display" style={{ fontSize: 22, color: dark ? 'var(--night)' : 'var(--marigold)' }}>{ROMAN[view.round]}</span>}
        <span style={{ fontSize: 15, fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {label ?? (view.stage === 'lobby' ? 'Lobby' : ROUND_NAMES[view.round])}
        </span>
      </span>
      <span style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
        {view.drink !== 'off' && (
          <span title={view.drink === 'sips' ? 'Sips on' : 'Shots on'} style={{ width: 30, height: 30, borderRadius: '50%', background: 'var(--red)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <GlassIcon size={16} color="#fff" />
          </span>
        )}
        <label title="Tap to change your selfie" style={{ display: 'flex', alignItems: 'center', gap: 8, height: 34, padding: '0 12px 0 3px', borderRadius: 999, background: dark ? 'var(--night)' : 'var(--panel)', color: dark ? 'var(--marigold)' : 'var(--cream)', cursor: 'pointer' }}>
          <span className={selfie === 'busy' ? 'pulse' : ''} style={{ display: 'flex' }}><Avatar view={view} name={view.me!} size={28} ring={selfie === 'error' ? 'var(--red)' : undefined} /></span>
          <span className="display" style={{ fontSize: 16 }}>{selfie === 'error' ? 'Retry' : view.me === GROOM ? 'Groom' : s?.total ?? 0}</span>
          <SelfieInput onState={setSelfie} />
        </label>
      </span>
    </div>
  );
}

export function Lobby({ view }: { view: View }) {
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const me = view.players.find((p) => p.name === view.me);
  return (
    <>
      <PhoneTop view={view} />
      <div className="center-stack">
        <button type="button" onClick={() => file.current?.click()} style={{ border: 0, background: 'transparent', padding: 0, position: 'relative' }} aria-label="Take a selfie">
          <span className={busy ? 'pulse' : ''} style={{ display: 'flex' }}><Avatar view={view} name={view.me!} size={150} ring="var(--marigold)" /></span>
          <span style={{ position: 'absolute', right: 4, bottom: 4, width: 46, height: 46, borderRadius: '50%', background: 'var(--coral)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 0 4px var(--night)' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
          </span>
        </button>
        <input ref={file} type="file" accept="image/*" capture="user" className="sr" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setBusy(true); setFailed(false); try { await uploadSelfie(f); } catch { setFailed(true); } finally { setBusy(false); } }} />
        <h1 className="display shadow-coral" style={{ fontSize: 46 }}>You&apos;re in.</h1>
        <p className="muted" style={{ fontSize: 18, maxWidth: 290 }}>{failed ? 'That selfie didn’t upload. Tap your circle to try again.' : me?.photo ? 'Looking good on the big screen. Tap your circle any time to retake.' : 'Tap your circle to snap a selfie. It shows up on the TV all night.'}</p>
        <p className="mono muted" style={{ fontSize: 13 }}>{view.players.filter((p) => p.joined).length} of {view.players.length} here</p>
      </div>
    </>
  );
}

export function Intro({ view }: { view: View }) {
  const r = view.round;
  const out = (r === 3 || r === 4) && view.sitOut[r] === view.me;
  const groomKey = view.me === GROOM && (r === 1 || r === 2);
  return (
    <>
      <PhoneTop view={view} />
      <div className="center-stack" style={{ alignItems: 'stretch', textAlign: 'left' }}>
        <span className="display" style={{ fontSize: 80, color: 'var(--marigold)', lineHeight: 1 }}>{ROMAN[r]}</span>
        <h1 style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.05 }}>{ROUND_NAMES[r]}</h1>
        <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 8, fontSize: 17 }}>
          {ROUND_RULES[r].map((x) => <li key={x}>{x}</li>)}
        </ul>
        {out && <div className="card-gold" style={{ fontWeight: 700 }}>You set this round, so you&apos;re the quizmaster. You&apos;ll get the round average.</div>}
        {groomKey && <div className="card-gold" style={{ fontWeight: 700 }}>You&apos;re the answer key this round. Your phone will tell you what to do.</div>}
        {view.total === 0 && <div className="card">This round hasn&apos;t been set up yet.</div>}
      </div>
    </>
  );
}

export function Scores({ view }: { view: View }) {
  const s = myScore(view);
  const final = view.stage === 'final';
  const leader = view.scores.rows[0];
  return (
    <>
      <PhoneTop view={view} label={final ? 'Final results' : `After round ${ROMAN[view.round]}`} />
      <div className="center-stack">
        {view.me === GROOM ? (
          <>
            <span className="kicker">Groom report card</span>
            {view.scores.groom.filter((g) => g.played).map((g) => (
              <div key={g.round} style={{ fontSize: 22, fontWeight: 700 }}>Round {ROMAN[g.round]}: {g.rank} of {g.of}</div>
            ))}
            <p className="muted">Look at the TV for the verdict.</p>
          </>
        ) : (
          <>
            <span className="kicker">{final ? 'You finished' : 'You are'}</span>
            <span className="display shadow-coral" style={{ fontSize: 96, lineHeight: 1 }}>#{s?.rank}</span>
            <span style={{ fontSize: 22, fontWeight: 700 }}>{fmt(s?.total ?? 0)} points</span>
            {final && leader && <p className="muted" style={{ fontSize: 17 }}>{leader.name === view.me ? `You know ${GROOM} best. Unbearable.` : `${leader.name} knows ${GROOM} best.`}</p>}
          </>
        )}
      </div>
    </>
  );
}

export function Waiting({ view, title, sub }: { view: View; title: string; sub?: string }) {
  return (
    <>
      <PhoneTop view={view} />
      <div className="center-stack">
        <span className="display pulse" style={{ fontSize: 40, color: 'var(--marigold)' }}>{title}</span>
        {sub && <p className="muted" style={{ fontSize: 17, maxWidth: 300 }}>{sub}</p>}
      </div>
    </>
  );
}

/** Number entry used by Round 2 (players + groom). */
export function Keypad({ value, onChange, prefix = '', unit = '', decimal = false, max = null }: { value: string; onChange: (v: string) => void; prefix?: string; unit?: string; decimal?: boolean; max?: number | null }) {
  const press = (d: string) => {
    if (d === '.' && value.includes('.')) return;
    const next = d === '.' && !value ? '0.' : value + d;
    if (/\.\d{3}$/.test(next)) return; // two decimal places is plenty
    if (max !== null && Number(next) > max) return; // e.g. a CGPA can't beat 10
    onChange(next.replace(/^0+(?=\d)/, '').slice(0, 12));
  };
  const n = value ? Number(value) : 0;
  return (
    <>
      <div className="card-cream" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span className="mono" style={{ fontSize: 12, letterSpacing: '0.16em', color: '#6b5a3a' }}>YOUR NUMBER{max !== null ? ` · MAX ${max}` : ''}</span>
        <span className="display" style={{ fontSize: value.length > 9 ? 36 : 50, lineHeight: 1.05, overflowWrap: 'anywhere' }}>
          {prefix}{decimal && value.includes('.') ? value : fmt(n)}{unit ? ` ${unit}` : ''}
        </span>
      </div>
      <div className="keypad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', decimal ? '.' : '00', '0'].map((k) => (
          <button key={k} className="key" type="button" onClick={() => press(k)}>{k}</button>
        ))}
        <button className="key" type="button" aria-label="Delete digit" onClick={() => onChange(value.slice(0, -1))}>⌫</button>
      </div>
    </>
  );
}

export function useConfirm() {
  const [armed, setArmed] = useState<string | null>(null);
  return {
    armed,
    tap: (id: string, fn: () => void) => {
      if (armed === id) { setArmed(null); fn(); } else { setArmed(id); setTimeout(() => setArmed((a) => (a === id ? null : a)), 3000); }
    },
  };
}
