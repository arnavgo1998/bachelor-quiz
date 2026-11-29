'use client';
import { CALL_WHO, ROUND3 } from '@/party.config';
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { drinkUnit } from '@/lib/logic';
import { ROMAN, ROUND_NAMES, ROUND_RULES } from '@/lib/client';
import { play } from '@/lib/sfx';
import { GROOM } from '@/lib/types';
import type { View } from '@/lib/view';
import { Avatar, GlassIcon, MicIcon, PhoneIcon } from '../ui';
import { Confetti, CountUp, useSequence } from './fx';

export const ordinal = (n: number) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');

const ACCENT = ['', 'var(--marigold)', 'var(--marigold)', 'var(--gold)', 'var(--poke-yellow)', 'var(--marigold)', 'var(--coral)'];

/** The persistent strip across the top of every live question. */
export function TopBar({ view, ink = 'var(--cream)' }: { view: View; ink?: string }) {
  const a = ACCENT[view.round];
  return (
    <div style={{ position: 'absolute', left: 56, right: 56, top: 30, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'space-between', zIndex: 5 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 14 }}>
        <span className="display" style={{ fontSize: 34, color: a, lineHeight: 1 }}>{ROMAN[view.round]}</span>
        <span style={{ fontSize: 20, fontWeight: 800, color: ink, letterSpacing: '-0.01em' }}>{ROUND_NAMES[view.round]}</span>
      </div>
      {view.round >= 5 ? <span className="display" style={{ fontSize: 22, color: a }}>Turn {view.q + 1}</span> : <div style={{ display: 'flex', gap: 8 }} aria-label={`${view.q + 1} of ${view.total}`}>
        {Array.from({ length: view.total }).map((_, i) => (
          <span key={i} style={{ width: i === view.q ? 34 : 12, height: 12, borderRadius: 6, background: i < view.q ? a : i === view.q ? a : 'rgba(255,243,220,0.18)', opacity: i < view.q ? 0.5 : 1, transition: 'width .4s ease' }} />
        ))}
      </div>}
      <div style={{ minWidth: 220, display: 'flex', justifyContent: 'flex-end' }}><DrinkingTag view={view} /></div>
    </div>
  );
}

export function DrinkingTag({ view }: { view: View }) {
  if (view.drink === 'off') return null;
  return (
    <span className="chip" style={{ background: 'var(--red)', color: '#fff', fontWeight: 800, height: 36, fontSize: 16, padding: '0 14px' }}>
      <GlassIcon size={18} color="#fff" /> {view.drink === 'sips' ? 'Sips on' : 'Shots on'}
    </span>
  );
}

/* ───────────── Lobby ───────────── */
export function Lobby({ view }: { view: View }) {
  const [qr, setQr] = useState('');
  const [host, setHost] = useState('');
  useEffect(() => {
    setHost(window.location.host);
    QRCode.toString(window.location.origin, { type: 'svg', margin: 0, color: { dark: '#0B1830', light: '#FFF3DC' } }).then(setQr);
  }, []);
  const joined = view.players.filter((p) => p.joined).length;
  // More than 12 people: five faces a row, smaller, so the join card still fits the TV.
  const big = view.players.length > 12;
  const av = big ? 44 : 60;
  return (
    <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(120% 80% at 30% 100%, #1b2f57 0%, var(--night) 60%)' }}>
      <div className="sun" style={{ position: 'absolute', left: 560, top: 300, width: 420, height: 420, animation: 'floaty 7s ease-in-out infinite' }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 560, bottom: 0, background: 'linear-gradient(180deg, #10305e, #0b2448)' }} />
      {[[540, 590, 360, 0.5, 6], [600, 616, 240, 0.38, 8], [650, 640, 140, 0.28, 10]].map(([l, t, w, o, d]) => (
        <div key={t} style={{ position: 'absolute', left: l, top: t, width: w, height: 3, background: '#ff9a4d', opacity: o, borderRadius: 2, animation: `drift ${d}s ease-in-out infinite alternate` }} />
      ))}

      <div style={{ position: 'absolute', left: 80, top: 78, width: 760 }}>
        <h1 className="display" style={{ fontSize: 122, lineHeight: 0.9, textShadow: '7px 7px 0 var(--coral)' }}>{GROOM}&apos;s<br />Last Quiz</h1>
        <p style={{ marginTop: 30, fontSize: 26, lineHeight: 1.3, maxWidth: 480, color: '#f2e6cc', fontWeight: 500 }}>
          Six rounds on everything he&apos;s ever said, ordered, paid off and posed for.
        </p>
        <div style={{ marginTop: 34, display: 'flex', flexWrap: 'wrap', gap: 10, maxWidth: 720 }}>
          {[1, 2, 3, 4, 5, 6].map((r) => (
            <span key={r} style={{ display: 'flex', alignItems: 'center', gap: 8, height: 40, padding: '0 14px', borderRadius: 999, background: '#132a50', fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', boxShadow: '0 4px 12px rgba(0,0,0,0.3)' }}>
              <span className="display" style={{ color: 'var(--marigold)', fontSize: 17 }}>{ROMAN[r]}</span>{ROUND_NAMES[r]}
            </span>
          ))}
        </div>
      </div>

      <div style={{ position: 'absolute', right: 64, top: 70, width: 360, padding: 28, borderRadius: 28, background: 'var(--cream)', color: 'var(--night)', display: 'flex', flexDirection: 'column', gap: 18, boxShadow: '0 0 0 6px var(--night), 0 0 0 10px var(--marigold), 0 30px 60px rgba(0,0,0,0.45)' }}>
        <div style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
          <div style={{ width: 150, height: 150, flexShrink: 0 }} dangerouslySetInnerHTML={{ __html: qr }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 28, fontWeight: 800, lineHeight: 1, whiteSpace: 'nowrap' }}>Scan to join</span>
            <span style={{ fontSize: 16, color: '#4a5468', lineHeight: 1.3 }}>Pick your name, snap a selfie.</span>
          </div>
        </div>
        <span className="mono" style={{ fontSize: 15, color: '#4a5468', marginTop: -4 }}>{host}</span>
        <div style={{ height: 2, background: 'rgba(11,24,48,0.12)' }} />
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${big ? 5 : 4}, minmax(0, 1fr))`, gap: big ? '8px 4px' : '16px 6px' }}>
          {view.players.map((p) => (
            <div key={p.name} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              {p.joined ? (
                <span key={p.photo ?? 'x'} className="pop"><Avatar view={view} name={p.name} size={av} ring={p.name === GROOM ? 'var(--marigold)' : undefined} /></span>
              ) : (
                <span style={{ width: av, height: av, borderRadius: '50%', border: '2.5px dashed #a7adba' }} />
              )}
              <span style={{ fontSize: big ? 12 : 14, fontWeight: 800, color: p.joined ? 'var(--night)' : '#8a91a0', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
            </div>
          ))}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <span className="display" style={{ fontSize: big ? 22 : 30, color: joined === view.players.length ? 'var(--green)' : 'var(--coral)' }}>{joined}/{view.players.length}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ───────────── Round intro ───────────── */
export function Intro({ view }: { view: View }) {
  const r = view.round;
  const qm = r === 3 || r === 4 ? view.sitOut[r] : null;
  const bg = r === 3 ? 'var(--kbc)' : r === 4 ? 'var(--poke-blue)' : 'var(--night)';
  useEffect(() => { play('sting'); }, [r]);
  return (
    <div style={{ position: 'absolute', inset: 0, background: bg, overflow: 'hidden' }}>
      {(r === 3 || r === 4) && <div className="rays-spin" style={{ background: r === 3 ? 'repeating-conic-gradient(rgba(244,197,66,0.09) 0 6deg, transparent 6deg 14deg)' : 'repeating-conic-gradient(var(--poke-blue) 0 7deg, var(--poke-light) 7deg 14deg)' }} />}
      {(r <= 2 || r >= 5) && <div className="sun" style={{ position: 'absolute', right: -160, bottom: -260, width: 640, height: 640, opacity: 0.85 }} />}
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', padding: '0 100px', gap: 70 }}>
        <span className={r === 4 ? 'toon' : 'display'} style={{ fontSize: 320, lineHeight: 1, color: r === 4 ? undefined : ACCENT[r], textShadow: r <= 2 || r >= 5 ? '12px 12px 0 var(--coral)' : r === 3 ? '0 0 60px rgba(244,197,66,0.5)' : undefined, WebkitTextStroke: r === 4 ? '18px var(--poke-ink)' : undefined, animation: 'xslam 0.5s cubic-bezier(.2,1.3,.4,1) both' }}>
          {ROMAN[r]}
        </span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 26, background: r === 4 ? 'rgba(10,26,58,0.9)' : undefined, padding: r === 4 ? 36 : 0, borderRadius: 28 }}>
          <h1 className={r === 3 ? 'display' : ''} style={{ fontSize: 84, fontWeight: 800, lineHeight: 0.98, letterSpacing: '-0.025em', animation: 'screenIn .5s .25s both' }}>{ROUND_NAMES[r]}</h1>
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {ROUND_RULES[r].map((x, i) => (
              <li key={x} style={{ display: 'flex', gap: 16, fontSize: 28, alignItems: 'baseline', animation: `screenIn .45s ${0.5 + i * 0.18}s both` }}>
                <span className="display" style={{ fontSize: 24, color: ACCENT[r], width: 22 }}>{i + 1}</span>{x}
              </li>
            ))}
          </ul>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', animation: 'screenIn .45s 1.2s both' }}>
            {qm && <span className="chip" style={{ height: 50, fontSize: 20, padding: '0 18px', background: 'rgba(255,243,220,0.12)' }}><Avatar view={view} name={qm} size={34} /> {qm} is quizmaster <MicIcon /></span>}
            <span className="chip" style={{ height: 50, fontSize: 20, padding: '0 18px 0 8px', background: 'var(--marigold)', color: 'var(--night)', fontWeight: 800 }}>
              <Avatar view={view} name={GROOM} size={34} /> {r <= 2 ? `${GROOM} is the answer key` : r === 6 ? 'Everyone takes a turn in the den' : r === 5 ? (view.r5Mode === 'all' ? 'Everyone takes a turn giving the clue' : `${GROOM} gives every clue`) : `${GROOM} plays this one`}
            </span>
            {view.total === 0 && r < 5 && <span className="chip" style={{ height: 50, fontSize: 20, background: 'var(--red)' }}>Not set up yet</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ───────────── Leaderboard (with overtakes) ───────────── */
export function Leaderboard({ view }: { view: View }) {
  const final = view.stage === 'final';
  const rows = view.scores.rows;
  const roundIdx = Math.min(5, view.round - 1);
  const ncols = view.scores.played?.[5] || view.round === 6 ? 6 : view.scores.played?.[4] || view.round === 5 ? 5 : 4;
  const cols = `60px 1fr repeat(${ncols}, ${ncols > 5 ? 50 : 58}px) 110px`;
  const key = `lb:${view.stage}:${view.round}:${rows.map((r) => r.total).join(',')}`;
  // Start in the order before this round's points, then let people overtake.
  const prev = rows.map((r) => ({ ...r, before: r.total - (view.stage === 'scores' || final ? r.rounds[roundIdx] : 0) }));
  const prevOrder = [...prev].sort((a, b) => b.before - a.before || a.name.localeCompare(b.name)).map((r) => r.name);
  const step = useSequenceAlways(key, [900, 2400, 3200]);
  const order = step >= 1 ? rows.map((r) => r.name) : prevOrder;
  // Up to 6 rows at full size; bigger groups shrink to fit the screen.
  const ROW = rows.length <= 6 ? 70 : Math.max(28, Math.floor(450 / rows.length));
  const k = ROW / 70;
  useEffect(() => {
    if (step === 1) play('countup');
    if (step === 2) play(final ? 'fanfare' : 'correct');
  }, [step, final]);

  const cards = view.scores.groom.filter((g) => g.played);
  const worst = cards.reduce((a, g) => Math.max(a, g.rank), 0);
  const grade = !cards.length ? '—' : worst <= 1 ? 'A+' : worst <= 2 ? 'B+' : worst <= 3 ? 'B–' : worst <= 4 ? 'C' : worst <= 5 ? 'C–' : 'F';
  const r4 = cards.find((g) => g.round === 4);
  const remark = r4 && r4.rank >= 4 ? `“Finished ${ordinal(r4.rank)} in a round about his own face. Must revise.”` : cards.length ? '“Knows himself reasonably well. Suspicious.”' : '“Report pending. Rounds III and IV still to come.”';

  return (
    <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(90% 70% at 30% 0%, #1b2f57 0%, var(--night) 70%)' }}>
      <div className="marquee" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 36 }} />
      <div className="marquee" style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 36 }} />
      {final && step >= 2 && <Confetti />}
      <div style={{ position: 'absolute', left: 92, top: 44 }}>
        <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--marigold)' }}>{final ? 'Final standings' : `After round ${ROMAN[view.round]}`}</div>
        <h1 className="display" style={{ fontSize: 64, lineHeight: 1, textShadow: '5px 5px 0 var(--coral)' }}>Who Knows {GROOM} Best</h1>
      </div>
      <div style={{ position: 'absolute', left: 92, top: 170, width: ncols > 5 ? 780 : 740, height: ROW * rows.length }}>
        <div style={{ position: 'absolute', top: -30, left: 0, right: 0, display: 'grid', gridTemplateColumns: cols, gap: 10, padding: '0 22px' }}>
          <span /><span />
          {[1, 2, 3, 4, 5, 6].slice(0, ncols).map((r) => <span key={r} className="display" style={{ fontSize: 15, textAlign: 'center', color: r - 1 === roundIdx ? 'var(--marigold)' : 'rgba(255,243,220,0.4)' }}>{ROMAN[r]}</span>)}
          <span />
        </div>
        {rows.map((r) => {
          const pos = order.indexOf(r.name);
          const top = pos === 0 && step >= 1 && r.total > 0;
          const p = prev.find((x) => x.name === r.name)!;
          return (
            <div key={r.name} style={{ position: 'absolute', left: 0, right: 0, top: pos * ROW, height: ROW - Math.round(10 * k), transition: 'top 0.9s cubic-bezier(.5,0,.2,1), background .4s, transform .4s', display: 'grid', gridTemplateColumns: cols, gap: 10, alignItems: 'center', padding: '0 22px', borderRadius: 16, background: top ? 'var(--marigold)' : 'rgba(18,38,74,0.9)', color: top ? 'var(--night)' : 'var(--cream)', transform: top && step >= 2 ? 'scale(1.03)' : 'none', boxShadow: top && step >= 2 ? '0 0 40px rgba(255,182,39,0.45)' : 'none' }}>
              <span className="display" style={{ fontSize: Math.round(30 * k) }}>{pos + 1}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: Math.round(14 * k), fontSize: Math.round(25 * Math.max(k, 0.6)), fontWeight: 800 }}>
                <Avatar view={view} name={r.name} size={Math.round(44 * k)} ring={top ? 'var(--night)' : undefined} />{r.name}
              </span>
              {r.rounds.slice(0, ncols).map((v, j) => {
                const hide = !final && j > roundIdx && !view.scores.played?.[j];
                return (
                <span key={j} className="mono" style={{ fontSize: Math.round(18 * Math.max(k, 0.75)), textAlign: 'center', opacity: hide ? 0.25 : 0.85 }}>
                  {hide ? '·' : <>{v}{r.avg[j] && <sup style={{ fontSize: 10, marginLeft: 2 }}>avg</sup>}</>}
                </span>
                );
              })}
              <span className="display" style={{ fontSize: Math.round(36 * Math.max(k, 0.6)), textAlign: 'right' }}>
                {step >= 1 ? <CountUp from={p.before} to={r.total} ms={1300} /> : p.before}
              </span>
            </div>
          );
        })}
      </div>
      <div style={{ position: 'absolute', right: 88, top: 200, width: 300, background: 'var(--cream)', color: 'var(--night)', borderRadius: 6, padding: '24px 24px 28px', boxShadow: '10px 10px 0 var(--coral)', transform: 'rotate(2.5deg)', display: 'flex', flexDirection: 'column', gap: 12, animation: 'screenIn .5s 1.6s both' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderBottom: '2px solid var(--night)', paddingBottom: 10 }}>
          <span style={{ fontSize: 16, fontWeight: 800 }}>Groom report card</span>
          <Avatar view={view} name={GROOM} size={34} />
        </div>
        {view.scores.groom.map((g) => (
          <div key={g.round} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 17 }}>
            <span>{g.round === 3 ? `III · ${ROUND3}` : 'IV · His own face'}</span>
            <span style={{ fontWeight: 800 }}>{g.played ? `${ordinal(g.rank)} of ${g.of}` : '—'}</span>
          </div>
        ))}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 6 }}>
          <span key={grade} className="display stamp" style={{ fontSize: 76, lineHeight: 1, color: 'var(--red)', animationDelay: '2.4s' }}>{grade}</span>
          <span style={{ fontSize: 16, lineHeight: 1.35, fontStyle: 'italic' }}>{remark}</span>
        </div>
      </div>
      {final && step >= 2 && rows[0] && (
        <div className="pop" style={{ position: 'absolute', left: 92, bottom: 34, display: 'flex', alignItems: 'center', gap: 14, background: 'var(--coral)', color: '#fff', borderRadius: 999, padding: '8px 26px 8px 8px', fontSize: 26, fontWeight: 800 }}>
          <Avatar view={view} name={rows[0].name} size={48} ring="#fff" /> {rows[0].name} knows {GROOM} best
        </div>
      )}
    </div>
  );
}

/** Like useSequence but always plays (leaderboards should animate even after a TV reload). */
function useSequenceAlways(key: string, delays: number[]) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    setStep(0);
    const ts = delays.map((d, i) => setTimeout(() => setStep(i + 1), d));
    return () => ts.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return step;
}

/* ───────────── Drinks ───────────── */
/**
 * Let the reveal land first (`lead` ms), then a big centre-screen DRINK with a siren,
 * then shrink to a corner banner so it never covers the scores.
 */
export function DrinkCallout({ view, lead }: { view: View; lead: number }) {
  const ds = view.drinks.filter((d) => !d.key.startsWith('r3:call'));
  const sig = ds.map((d) => d.key).join('|');
  const [phase, setPhase] = useState<'wait' | 'big' | 'dock'>('dock');
  const seen = useRef('');
  useEffect(() => {
    if (!sig) { seen.current = ''; return; }
    if (sig === seen.current) return;
    seen.current = sig;
    setPhase('wait');
    const a = setTimeout(() => { setPhase('big'); play('drink'); }, lead);
    const b = setTimeout(() => setPhase('dock'), lead + 4200);
    return () => { clearTimeout(a); clearTimeout(b); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  if (!ds.length || phase === 'wait') return null;
  const unit = (d: (typeof ds)[number]) => `${d.give ? 'hands out ' : ''}${d.amount} ${drinkUnit(d.level, d.amount)}`;

  if (phase === 'big')
    return (
      <div style={{ position: 'absolute', inset: 0, zIndex: 20, background: 'rgba(5,10,20,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ background: 'var(--red)', color: '#fff', borderRadius: 32, padding: '34px 48px 38px', maxWidth: 1040, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22, boxShadow: '0 16px 0 #6d140c', animation: 'xslam .35s cubic-bezier(.2,1.3,.4,1) both' }}>
          <span className="display" style={{ fontSize: 110, lineHeight: 0.9 }}>Drink!</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '16px 30px' }}>
            {ds.map((d, i) => (
              <span key={d.key} style={{ display: 'flex', alignItems: 'center', gap: 12, animation: `screenIn .35s ${0.2 + i * 0.12}s both` }}>
                <Avatar view={view} name={d.name} size={58} ring="#fff" />
                <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.1 }}>
                  <span style={{ fontSize: 28, fontWeight: 800 }}>{d.name} · {unit(d)}</span>
                  <span style={{ fontSize: 18, opacity: 0.8 }}>{d.reason}</span>
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>
    );

  return (
    <div style={{ position: 'absolute', top: view.round === 4 ? 44 : 24, ...(view.round === 4 ? { left: 24 } : { right: 56 }), zIndex: 20, maxWidth: 640, background: 'var(--red)', color: '#fff', borderRadius: 999, padding: '6px 20px 6px 8px', display: 'flex', alignItems: 'center', gap: 12, fontSize: 17, fontWeight: 700, boxShadow: '0 6px 0 #6d140c', whiteSpace: 'nowrap', animation: 'screenIn .3s both' }}>
      <span style={{ display: 'flex' }}>{ds.slice(0, 7).map((d, i) => <span key={d.key} style={{ marginLeft: i ? -10 : 0 }}><Avatar view={view} name={d.name} size={32} ring="var(--red)" /></span>)}</span>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>Drinking: {ds.map((d) => `${d.name} ${d.amount}`).join(' · ')}</span>
    </div>
  );
}

/* ───────────── Call lifeline ───────────── */
export function PhoneCall({ view }: { view: View }) {
  if (view.partnerCall !== 'calling') return null;
  const drinking = view.drinks.some((d) => d.key.startsWith('r3:call'));
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 30, background: 'var(--kbc)', overflow: 'hidden', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 30 }}>
      <div className="rays-spin" style={{ background: 'repeating-conic-gradient(rgba(244,197,66,0.1) 0 6deg, transparent 6deg 14deg)', animationDuration: '30s' }} />
      <div style={{ position: 'relative', width: 230, height: 230, borderRadius: '50%', background: 'var(--gold)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 0 18px rgba(244,197,66,0.22), 0 0 0 40px rgba(244,197,66,0.08)', animation: 'ring 1.1s ease-in-out infinite' }}>
        <PhoneIcon size={120} color="#2E1257" />
      </div>
      <span className="display" style={{ position: 'relative', fontSize: 100, color: 'var(--cream)', lineHeight: 1 }}>Calling {CALL_WHO}…</span>
      <span style={{ position: 'relative', fontSize: 28, color: 'var(--lav)' }}>Speaker on. Everyone hears the answer.</span>
      {drinking && <span className="chip" style={{ position: 'relative', height: 52, fontSize: 22, padding: '0 20px', background: 'var(--red)', color: '#fff', fontWeight: 800 }}><GlassIcon color="#fff" /> Everyone drinks for making the call</span>}
    </div>
  );
}

export { useSequence };
