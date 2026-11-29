'use client';
import { CALL_WHO } from '@/party.config';
import { useEffect, useRef, useState } from 'react';
import { fmt, useCountdown } from '@/lib/client';
import { play } from '@/lib/sfx';
import { GROOM, LETTERS } from '@/lib/types';
import type { View } from '@/lib/view';
import { Avatar, MicIcon, PhoneIcon } from '../ui';
import { TopBar } from './common';
import { BigX, CountUp, Typewriter, useSequence } from './fx';

/** Fires `fn` whenever `value` grows (not on first render). */
function useGrows(value: number, fn: (prev: number) => void) {
  const prev = useRef<number | null>(null);
  useEffect(() => {
    if (prev.current !== null && value > prev.current) fn(prev.current);
    prev.current = value;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
}

const Q = ({ children, size = 54, max = 1120 }: { children: React.ReactNode; size?: number; max?: number }) => (
  <h1 style={{ position: 'absolute', left: 56, top: 100, maxWidth: max, fontSize: size, lineHeight: 1.04, fontWeight: 800, letterSpacing: '-0.025em', animation: 'screenIn .5s .1s both' }}>{children}</h1>
);

/* ───────────── I · Top 6 Feud ───────────── */
export function TvFeud({ view }: { view: View }) {
  const r1 = view.r1!;
  const bonusLeft = useCountdown(r1.bonusEndsIn, r1.bonusEndsIn !== null);
  const strikes = r1.log.filter((l) => l.result === 'strike').length;
  const found = r1.tiles.filter((t) => t.by).length;
  const unfound = r1.tiles.filter((t) => !t.by).map((t) => t.rank).reverse();
  const step = useSequence(`r1:${view.q}`, unfound.map((_, i) => 500 + i * 650), r1.revealed);
  const [xKey, setXKey] = useState(0);
  const [fresh, setFresh] = useState<number | null>(null);
  const foundRanks = useRef<number[]>([]);
  const funnies = [...r1.log.filter((l) => l.funny).map((l) => ({ name: l.name, guess: l.guess })), ...r1.bonusLog.filter((l) => l.funny).map((l) => ({ name: l.name, guess: l.guess }))];
  const [laugh, setLaugh] = useState<{ name: string; guess: string; k: number } | null>(null);
  const bonusMisses = r1.bonusLog.filter((l) => l.result === 'miss');
  useGrows(strikes, () => { setXKey((k) => k + 1); play('strike'); });
  useGrows(found, () => {
    const now = r1.tiles.filter((t) => t.by).map((t) => t.rank);
    const newest = now.find((rk) => !foundRanks.current.includes(rk));
    if (newest) setFresh(newest);
    play('flip');
    setTimeout(() => play('countup'), 450);
  });
  useEffect(() => { foundRanks.current = r1.tiles.filter((t) => t.by).map((t) => t.rank); }, [found, r1.tiles]);
  useGrows(funnies.length, () => { const f = funnies.at(-1)!; setLaugh({ ...f, k: Date.now() }); play('jingle'); });
  useEffect(() => { if (!laugh) return; const t = setTimeout(() => setLaugh(null), 2800); return () => clearTimeout(t); }, [laugh]);
  useGrows(bonusMisses.length, () => play('wrong', { volume: 0.5 }));
  useGrows(r1.bonus ? 1 : 0, () => play('sting'));
  useGrows(r1.pending ? 1 : 0, () => play('whoosh'));
  useEffect(() => { if (r1.revealed && step > 0 && step <= unfound.length) play('flip', { volume: 0.7 }); }, [step, r1.revealed, unfound.length]);

  const now = !r1.groomLocked ? { name: GROOM, label: `${GROOM} is ranking his top 6` } : r1.pending ? { name: r1.pending.name, label: r1.pending.id ? '⚡ Bonus · the groom is deliberating' : 'The groom is deliberating', guess: r1.pending.guess } : r1.turn ? { name: r1.turn, label: 'Your turn' } : null;
  const shownPts = (t: { pts: number; bonus?: boolean }) => (t.bonus ? Math.ceil(t.pts / 2) : t.pts);

  return (
    <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(80% 70% at 35% 60%, #16305c 0%, var(--night) 70%)' }}>
      <TopBar view={view} />
      <Q size={50} max={1160}>{r1.prompt}</Q>
      <div key={xKey} className={xKey ? 'shake' : ''} style={{ position: 'absolute', left: 56, top: 228, width: 820, height: 450, borderRadius: 26, padding: 20, background: '#060d19', boxShadow: 'inset 0 0 0 3px var(--marigold), 0 0 0 8px #060d19, 0 0 0 11px rgba(255,182,39,0.3)', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gridTemplateRows: 'repeat(3, minmax(0, 1fr))', gap: 14 }}>
        {[1, 2, 3, 4, 5, 6].map((rank) => {
          const t = r1.tiles[rank - 1];
          const revealIdx = unfound.indexOf(rank);
          const show = t.text && (t.by || (r1.revealed && step > revealIdx));
          return show ? (
            <div key={`s${rank}`} className="flip3d" style={{ borderRadius: 14, display: 'flex', alignItems: 'stretch', overflow: 'hidden', background: t.by ? 'var(--cream)' : '#2c3d5c', color: t.by ? 'var(--night)' : '#d7cdb6', position: 'relative' }}>
              <span style={{ flexGrow: 1, display: 'flex', alignItems: 'center', gap: 14, padding: '0 18px', minWidth: 0 }}>
                {t.by ? <Avatar view={view} name={t.by} size={46} /> : <span className="display" style={{ fontSize: 22, opacity: 0.5, width: 46, textAlign: 'center' }}>{rank}</span>}
                <span style={{ fontSize: 29, fontWeight: 800, letterSpacing: '-0.015em', lineHeight: 1.05, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{t.text}</span>
              </span>
              <span className="display" style={{ width: 96, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: t.bonus ? 36 : 44, background: t.by ? (t.bonus ? 'var(--marigold)' : 'var(--coral)') : '#3d4e6e', color: t.bonus ? 'var(--night)' : '#fff' }}>{t.bonus ? `⚡${shownPts(t)}` : t.pts}</span>
              {fresh === rank && t.by && <span key={`f${found}`} className="display" style={{ position: 'absolute', right: 18, top: 10, fontSize: 40, color: 'var(--coral)', animation: 'flyup 1.4s ease-out both', textShadow: '0 2px 0 #fff' }}>+{shownPts(t)}</span>}
            </div>
          ) : (
            <div key={`h${rank}`} style={{ borderRadius: 14, background: 'linear-gradient(180deg,#2457b8,#1b4594)', boxShadow: 'inset 0 0 0 2px rgba(255,255,255,0.14), inset 0 -6px 0 rgba(0,0,0,0.25)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span className="display" style={{ width: 70, height: 70, borderRadius: '50%', background: 'var(--night)', boxShadow: '0 0 0 4px var(--marigold)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 34, color: 'var(--marigold)' }}>{rank}</span>
            </div>
          );
        })}
      </div>

      <div style={{ position: 'absolute', left: 906, right: 56, top: 228, display: 'flex', flexDirection: 'column', gap: 14 }}>
        {now ? (
          <div key={now.label + now.name} style={{ background: 'var(--marigold)', color: 'var(--night)', borderRadius: 22, padding: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 10, animation: 'xslam .38s cubic-bezier(.2,1.3,.4,1) both' }}>
            <Avatar view={view} name={now.name} size={104} ring="var(--night)" />
            <span style={{ fontSize: 32, fontWeight: 800, lineHeight: 1 }}>{now.name}</span>
            <span style={{ fontSize: 16, fontWeight: 700, opacity: 0.75 }}>{now.label}</span>
            {now.guess && <span className="display" style={{ fontSize: 28, lineHeight: 1.08, overflowWrap: 'anywhere' }}>“<Typewriter text={now.guess} />”</span>}
          </div>
        ) : r1.bonus && !r1.revealed ? (
          <div key="bonus" style={{ background: 'var(--marigold)', color: 'var(--night)', borderRadius: 22, padding: 22, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 6, animation: 'xslam .38s cubic-bezier(.2,1.3,.4,1) both' }}>
            <span className="display" style={{ fontSize: 46, lineHeight: 1 }}>⚡ BONUS{bonusLeft !== null ? <span style={{ marginLeft: 14, color: bonusLeft <= 5 ? 'var(--red)' : 'inherit' }}>{bonusLeft}s</span> : null}</span>
            <span style={{ fontSize: 22, fontWeight: 800 }}>{bonusLeft === 0 ? 'Time’s up!' : 'Fastest finger. Everyone, guess now!'}</span>
            <span style={{ fontSize: 16, fontWeight: 700, opacity: 0.75 }}>First right answer wins the tile · half points</span>
          </div>
        ) : (
          <div style={{ background: 'rgba(255,243,220,0.08)', borderRadius: 22, padding: 22, fontSize: 24, fontWeight: 800, textAlign: 'center' }}>{r1.revealed ? 'The full board' : 'Everyone has guessed'}</div>
        )}
        {r1.bonus && bonusMisses.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
            {bonusMisses.slice(-6).map((l) => (
              <span key={l.id} style={{ fontSize: 16, fontWeight: 700, padding: '4px 10px', borderRadius: 999, background: 'rgba(255,243,220,0.08)', color: l.funny ? 'var(--marigold)' : 'var(--salmon)', textDecoration: l.funny ? 'none' : 'line-through' }}>{l.funny ? '😂 ' : ''}{l.guess} · {l.name}</span>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
          {r1.order.map((name) => {
            const l = r1.log.find((x) => x.name === name);
            const isNow = now?.name === name;
            return (
              <span key={name} title={name} style={{ position: 'relative', opacity: l || isNow ? 1 : 0.4 }}>
                <Avatar view={view} name={name} size={44} ring={isNow ? 'var(--marigold)' : l?.result === 'strike' ? 'var(--red)' : l ? 'var(--green)' : undefined} />
                {l?.result === 'funny' && <span style={{ position: 'absolute', right: -6, bottom: -6, fontSize: 20 }}>😂</span>}
                {l?.result === 'strike' && <span style={{ position: 'absolute', right: -4, bottom: -4, width: 20, height: 20, borderRadius: 6, background: 'var(--red)', color: '#fff', fontSize: 13, fontWeight: 900, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</span>}
              </span>
            );
          })}
        </div>
      </div>
      {xKey > 0 && <BigX key={xKey} />}
      {laugh && (
        <div key={laugh.k} style={{ position: 'absolute', left: 0, right: 0, top: 250, display: 'flex', justifyContent: 'center', pointerEvents: 'none', zIndex: 5 }}>
          <div style={{ background: 'var(--marigold)', color: 'var(--night)', borderRadius: 28, padding: '22px 34px', display: 'flex', alignItems: 'center', gap: 20, boxShadow: '0 14px 0 var(--night), 0 30px 80px rgba(0,0,0,0.5)', transform: 'rotate(-3deg)', animation: 'xslam .45s cubic-bezier(.2,1.4,.4,1) both' }}>
            <span style={{ fontSize: 96, lineHeight: 1 }}>😂</span>
            <span style={{ display: 'flex', flexDirection: 'column', gap: 4, maxWidth: 640 }}>
              <span className="display" style={{ fontSize: 44, lineHeight: 1 }}>{GROOM} loved it! +1</span>
              <span style={{ fontSize: 28, fontWeight: 800, overflowWrap: 'anywhere' }}>“{laugh.guess}” · {laugh.name}</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/* ───────────── II · Don't Go Over ───────────── */
export function TvClosest({ view }: { view: View }) {
  const r2 = view.r2!;
  const money = (n: number) => `${r2.prefix}${fmt(n)}${r2.unit ? ` ${r2.unit}` : ''}`;
  useGrows(r2.locked.length, () => play('lock'));
  // Six fit in one row at full size; bigger groups wrap into two smaller rows.
  const friends = view.players.filter((p) => p.name !== GROOM);
  const big = friends.length > 6;
  const perRow = big ? Math.ceil(friends.length / (friends.length > 9 ? 2 : 1)) : friends.length;
  const colW = big ? Math.floor(1168 / perRow) : 170;
  const av = big ? Math.min(96, colW - 24) : 128;
  return (
    <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(80% 70% at 50% 100%, #16305c 0%, var(--night) 70%)' }}>
      <TopBar view={view} />
      <Q size={r2.question.length > 70 ? 48 : 56}>{r2.question}</Q>
      {!r2.revealed ? (
        <>
          <div style={{ position: 'absolute', left: 56, right: 56, top: big ? 300 : 330, display: 'flex', flexWrap: 'wrap', rowGap: 16, justifyContent: big ? 'center' : 'space-between' }}>
            {friends.map((p, i) => {
              const on = r2.locked.includes(p.name);
              return (
                <div key={p.name} style={{ position: 'relative', width: colW, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: big ? 6 : 12, animation: `screenIn .4s ${0.2 + i * 0.07}s both` }}>
                  <span style={{ opacity: on ? 1 : 0.35, filter: on ? 'none' : 'grayscale(0.8)', transition: 'all .3s' }}><Avatar view={view} name={p.name} size={av} ring={on ? 'var(--marigold)' : undefined} /></span>
                  <span style={{ fontSize: big ? 18 : 22, fontWeight: 800, opacity: on ? 1 : 0.5 }}>{p.name}</span>
                  {on && <span className="stamp display" style={{ position: 'absolute', top: Math.round(av * 0.34), fontSize: big ? 18 : 26, color: 'var(--night)', background: 'var(--marigold)', padding: '2px 12px', borderRadius: 8, boxShadow: '0 4px 0 #9a6a0a' }}>Locked</span>}
                </div>
              );
            })}
          </div>
          <div style={{ position: 'absolute', left: 56, bottom: 44, display: 'flex', alignItems: 'center', gap: 16 }}>
            <Avatar view={view} name={GROOM} size={56} ring="var(--marigold)" />
            <span className={r2.groomLocked ? '' : 'pulse'} style={{ fontSize: 24, fontWeight: 700 }}>{r2.groomLocked ? `${GROOM} has locked in the real number.` : `${GROOM} is typing the real number…`}</span>
          </div>
        </>
      ) : (
        <ClosestReveal view={view} money={money} />
      )}
    </div>
  );
}

function ClosestReveal({ view, money }: { view: View; money: (n: number) => string }) {
  const r2 = view.r2!;
  const answer = r2.answer!;
  const res = r2.result!;
  const guesses = r2.guesses ?? [];
  const n = guesses.length;
  const T0 = 1700;
  const tAnswer = T0 + n * 650 + 300;
  const step = useSequence(`r2:${view.q}`, [...guesses.map((_, i) => T0 + i * 650), tAnswer, tAnswer + 1500, tAnswer + 2500]);
  const shownPins = Math.min(step, n);
  const answerIn = step > n;
  const bustIn = step > n + 1;
  const resultIn = step > n + 2;
  useEffect(() => {
    if (step === 0) play('drumroll');
    else if (step <= n) play('tick');
    else if (step === n + 1) play('reveal');
    else if (step === n + 2 && res.busts.length) play('bust');
    else if (step === n + 3) play(res.winners.length ? 'correct' : 'wrong');
  }, [step, n, res.busts.length, res.winners.length]);

  const W = 1120;
  // Zoom the line to where the guesses are (CGPAs bunch around 8, CIBIL around 750), with far-off outliers pinned to the ends.
  const vals = [answer, ...guesses.map((g) => g.value)].filter((v) => v <= answer * 2 && v >= answer / 3);
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  const span = Math.max(hi - lo, answer * 0.04, 0.1);
  lo -= span * 0.35;
  hi += span * 0.35;
  if (lo < span * 0.6) lo = 0;
  const tick = 10 ** Math.floor(Math.log10(hi - lo)) / 2;
  lo = Math.max(0, Math.floor(lo / tick) * tick);
  hi = Math.ceil(hi / tick) * tick;
  if (r2.max !== null) hi = Math.min(hi, r2.max); // a CGPA scale stops at 10, a rating at 5
  const max = hi;
  const tidy = (n: number) => Math.round(n * 100) / 100;
  const x = (v: number) => Math.max(0, Math.min(W, ((v - lo) / (hi - lo)) * W));
  let lastX = -999;
  let tier = 0;
  const pins = guesses.map((g) => {
    const px = x(g.value);
    tier = px - lastX < 130 ? (tier + 1) % 2 : 0;
    lastX = px;
    return { ...g, px, tier };
  });
  const heartbreak = guesses.filter((g) => g.value > answer).sort((a, b) => a.value - b.value)[0];
  const winVal = guesses.find((g) => g.name === res.winners[0])?.value ?? 0;

  return (
    <>
      <div style={{ position: 'absolute', left: 80, right: 80, top: 250, height: 300 }}>
        {answerIn && <div style={{ position: 'absolute', left: x(answer), right: 0, top: 0, bottom: 46, borderRadius: '0 16px 16px 0', background: 'repeating-linear-gradient(135deg,rgba(194,38,26,0.32) 0 12px,rgba(194,38,26,0.14) 12px 24px)', animation: 'screenIn .4s both' }} />}
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 46, height: 5, background: 'var(--cream)', borderRadius: 3 }} />
        <span className="mono" style={{ position: 'absolute', left: 0, bottom: 10, fontSize: 16, color: 'var(--muted)' }}>{lo > 0 ? '≤ ' : ''}{money(tidy(lo))}</span>
        <span className="mono" style={{ position: 'absolute', right: 0, bottom: 10, fontSize: 16, color: 'var(--muted)' }}>{money(tidy(max))}{r2.max !== null && max >= r2.max ? '' : '+'}</span>
        {answerIn && (
          <div style={{ position: 'absolute', left: x(answer), top: -70, bottom: 30, width: 0, animation: 'dropin .45s cubic-bezier(.2,1.2,.4,1) both' }}>
            <div style={{ position: 'absolute', left: -3, top: 60, bottom: 0, width: 6, background: 'var(--marigold)', borderRadius: 3, boxShadow: '0 0 24px var(--marigold)' }} />
            <span className="display" style={{ position: 'absolute', left: 0, top: 0, transform: 'translateX(-50%)', whiteSpace: 'nowrap', fontSize: 50, lineHeight: 1, color: 'var(--marigold)', textShadow: '4px 4px 0 var(--coral)' }}>
              <CountUp to={answer} ms={900} format={money} />
            </span>
          </div>
        )}
        {step === 0 && <div className="display pulse" style={{ position: 'absolute', left: 0, right: 0, top: 70, textAlign: 'center', fontSize: 48, color: 'var(--marigold)' }}>Lowest to highest…</div>}
        {pins.slice(0, shownPins).map((g) => {
          const bust = bustIn && g.value > answer;
          const win = resultIn && res.winners.includes(g.name);
          const c = bust ? 'var(--salmon)' : win ? 'var(--marigold)' : 'var(--cream)';
          return (
            <div key={g.name} style={{ position: 'absolute', bottom: 46, left: g.px, width: 130, marginLeft: -65, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, animation: 'dropin .4s cubic-bezier(.2,1.2,.4,1) both' }}>
              <span className="mono" style={{ fontSize: 17, color: c, fontWeight: 500, whiteSpace: 'nowrap' }}>{money(g.value)}</span>
              <span style={{ position: 'relative', transform: win ? 'scale(1.15)' : 'none', transition: 'transform .4s' }}>
                <span style={{ opacity: bust ? 0.55 : 1, display: 'flex' }}><Avatar view={view} name={g.name} size={56} ring={win ? 'var(--marigold)' : undefined} /></span>
                {bust && <span className="stamp display" style={{ position: 'absolute', left: -14, top: 12, fontSize: 22, color: '#fff', background: 'var(--red)', padding: '0 8px', borderRadius: 6 }}>BUST</span>}
              </span>
              <span style={{ fontSize: 16, fontWeight: 800, color: c }}>{g.name}</span>
              <span style={{ width: 3, height: 18 + g.tier * 96, borderRadius: 2, background: c }} />
            </div>
          );
        })}
      </div>
      {resultIn && (
        <div style={{ position: 'absolute', left: 56, right: 56, bottom: 40, display: 'flex', gap: 16, animation: 'screenIn .45s both' }}>
          <div style={{ flexGrow: 1, background: res.winners.length ? 'var(--marigold)' : 'rgba(255,243,220,0.08)', color: res.winners.length ? 'var(--night)' : 'var(--cream)', borderRadius: 22, padding: '14px 26px 14px 14px', display: 'flex', alignItems: 'center', gap: 18 }}>
            {res.winners.length ? <span style={{ display: 'flex' }}>{res.winners.map((w, i) => <span key={w} style={{ marginLeft: i ? -14 : 0 }}><Avatar view={view} name={w} size={64} ring="var(--night)" /></span>)}</span> : null}
            <span style={{ display: 'flex', flexDirection: 'column', flexGrow: 1 }}>
              <span style={{ fontSize: 16, fontWeight: 800, opacity: 0.7 }}>{res.exact ? 'Bang on. Exact.' : res.winners.length ? 'Closest without going over' : 'Everyone went over'}</span>
              <span style={{ fontSize: 32, fontWeight: 800, lineHeight: 1.05 }}>{res.winners.length ? `${res.winners.join(' & ')}${res.exact ? '' : `, ${money(answer - winVal)} under`}` : 'Nobody scores.'}</span>
            </span>
            {res.winners.length > 0 && <span className="display" style={{ fontSize: 56 }}>+{res.exact ? 5 : 3}</span>}
          </div>
          {heartbreak && (
            <div style={{ width: 360, background: 'rgba(194,38,26,0.18)', boxShadow: 'inset 0 0 0 2px rgba(255,138,112,0.5)', borderRadius: 22, padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
              <Avatar view={view} name={heartbreak.name} size={52} />
              <span style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.2 }}>Heartbreak: {heartbreak.name} went over by {money(heartbreak.value - answer)}</span>
            </div>
          )}
        </div>
      )}
    </>
  );
}

/* ───────────── III · KBC-style ladder ───────────── */
export function TvKbc({ view }: { view: View }) {
  const r3 = view.r3!;
  const step = useSequence(`r3:${view.q}`, [1900, 3000], r3.revealed);
  const settled = !r3.revealed || step >= 2;
  const climbing = r3.statuses.filter((s) => s.status === 'climbing');
  const level = Math.max(0, ...r3.statuses.filter((s) => s.status === 'climbing' || s.status === 'won').map((s) => s.level));
  useGrows(r3.locked.length, () => play('lock'));
  useEffect(() => {
    if (!r3.revealed) return;
    if (step === 0) play('heartbeat');
    if (step === 1) play((r3.picks ?? []).some((p) => p.choice === r3.correct) ? 'correct' : 'wrong');
  }, [step, r3.revealed, r3.picks, r3.correct]);

  return (
    <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(70% 60% at 40% 45%, #2a0f52 0%, var(--kbc) 75%)', overflow: 'hidden' }}>
      <div className="rays-spin" style={{ left: '40%', background: 'repeating-conic-gradient(rgba(244,197,66,0.06) 0 6deg, transparent 6deg 14deg)' }} />
      <TopBar view={view} />
      <div style={{ position: 'absolute', left: 48, top: 110, width: 900, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="hex hexwrap" style={{ animation: 'screenIn .5s both' }}>
          <div className="hex hexin" style={{ padding: '30px 70px', minHeight: 150, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <h1 style={{ textAlign: 'center', fontSize: r3.question.length > 80 ? 32 : 40, lineHeight: 1.12, fontWeight: 700 }}>{r3.question}</h1>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '16px 20px' }}>
          {LETTERS.map((l, i) => {
            const who = (r3.picks ?? []).filter((p) => p.choice === l);
            const picked = r3.revealed && who.length > 0;
            const right = r3.revealed && step >= 1 && r3.correct === l;
            const wrong = r3.revealed && step >= 1 && picked && r3.correct !== l;
            const fill = right ? 'var(--green)' : wrong ? '#8f1d14' : picked ? '#b9861a' : 'linear-gradient(180deg, var(--kbc-2) 0%, #1c0a3a 100%)';
            return (
              <div key={l} className="hex" style={{ padding: 3, background: right ? '#9ff0cd' : picked && step === 0 ? '#ffe08a' : 'var(--gold)', animation: right ? 'flash3 1s ease both' : picked && step === 0 ? 'amber 0.9s ease-in-out infinite' : `screenIn .4s ${0.15 + i * 0.08}s both` }}>
                <div className="hex" style={{ minHeight: 86, padding: '10px 48px', display: 'flex', alignItems: 'center', gap: 16, background: fill, color: '#fff', transition: 'background .3s' }}>
                  <span className="display" style={{ fontSize: 26, color: right || wrong || picked ? '#fff' : 'var(--gold)' }}>{l}</span>
                  <span style={{ flexGrow: 1, fontSize: r3.options[i].length > 28 ? 21 : 25, fontWeight: 600, lineHeight: 1.12 }}>{r3.options[i]}</span>
                  <span style={{ display: 'flex' }}>{who.map((p, k) => <span key={p.name} style={{ marginLeft: k ? -12 : 0 }}><Avatar view={view} name={p.name} size={38} ring="#fff" /></span>)}</span>
                </div>
              </div>
            );
          })}
        </div>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
          {r3.statuses.map((s) => {
            const locked = !r3.revealed && r3.locked.includes(s.name);
            const off = settled && (s.status === 'out' || s.status === 'walked');
            return (
              <span key={s.name} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, opacity: off ? 0.45 : 1, transition: 'opacity .5s' }}>
                <span style={{ position: 'relative' }}>
                  <Avatar view={view} name={s.name} size={r3.statuses.length > 12 ? 40 : 52} ring={locked ? 'var(--gold)' : s.status === 'won' ? 'var(--green)' : undefined} />
                  {settled && r3.revealed && s.fellAt === view.q && s.status === 'climbing' && <span className="stamp" style={{ position: 'absolute', left: -6, top: 14, fontSize: 13, fontWeight: 900, color: '#fff', background: 'var(--red)', padding: '1px 6px', borderRadius: 4 }}>FELL</span>}
                  {settled && s.status === 'out' && <span className="stamp" style={{ position: 'absolute', left: -6, top: 14, fontSize: 13, fontWeight: 900, color: '#fff', background: 'var(--red)', padding: '1px 6px', borderRadius: 4 }}>OUT</span>}
                  {settled && s.status === 'walked' && <span className="stamp" style={{ position: 'absolute', left: -8, top: 14, fontSize: 12, fontWeight: 900, color: 'var(--kbc-2)', background: 'var(--lav)', padding: '1px 5px', borderRadius: 4 }}>WALKED</span>}
                </span>
                <span className="mono" style={{ fontSize: 14, color: 'var(--gold)' }}>{s.banked}</span>
              </span>
            );
          })}
          {r3.quizmaster && <span className="chip" style={{ marginLeft: 'auto', height: 40, fontSize: 16, background: 'rgba(255,243,220,0.1)' }}><MicIcon size={16} /> {r3.quizmaster} asks</span>}
        </div>
      </div>
      <div style={{ position: 'absolute', right: 48, top: 110, bottom: 40, width: 236, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <ol style={{ flexGrow: 1, margin: 0, padding: 12, listStyle: 'none', display: 'flex', flexDirection: 'column-reverse', justifyContent: 'center', gap: 4, borderRadius: 20, background: 'rgba(20,7,43,0.8)', boxShadow: 'inset 0 0 0 2px rgba(244,197,66,0.35)' }}>
          {r3.ladder.map((pts, i) => {
            const lvl = i + 1;
            const target = settled ? level + (climbing.length ? 1 : 0) : level + 1;
            const current = lvl === target;
            const safe = r3.safe.includes(lvl);
            return (
              <li key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: Math.min(48, 470 / r3.ladder.length), padding: '0 14px', borderRadius: 10, fontSize: 21, background: current ? 'var(--gold)' : undefined, color: current ? 'var(--kbc-2)' : safe ? 'var(--gold)' : lvl <= level ? 'var(--cream)' : '#8e7cad', transition: 'background .5s, color .5s', boxShadow: current ? '0 0 24px rgba(244,197,66,0.6)' : 'none' }}>
                <span className="display" style={{ fontSize: 17 }}>{lvl}</span>
                <span style={{ fontWeight: current || safe ? 800 : 600 }}>{pts}{safe ? ' ★' : ''}</span>
              </li>
            );
          })}
        </ol>
        <div style={{ borderRadius: 16, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, fontWeight: 700, color: view.partnerCall === 'unused' ? 'var(--gold)' : '#8e7cad', boxShadow: `inset 0 0 0 2px ${view.partnerCall === 'unused' ? 'var(--gold)' : '#3d2466'}` }}>
          <PhoneIcon size={22} color="currentColor" /> {view.partnerCall === 'unused' ? `Call ${CALL_WHO} · 1 left` : `${CALL_WHO} has been called`}
        </div>
      </div>
    </div>
  );
}

/* ───────────── IV · When's That the groom? ───────────── */
const BLUR = [15, 9, 5, 2];
export function TvWhens({ view }: { view: View }) {
  const r4 = view.r4!;
  const step = useSequence(`r4:${view.q}`, [1500, 2600], r4.revealed);
  const hidden = !r4.revealed || step < 1;
  const filter = hidden ? (r4.cutout ? 'brightness(0)' : `blur(${BLUR[Math.min(view.clue, 3)]}px) saturate(1.3)`) : 'none';
  const groom = r4.guesses?.find((g) => g.name === GROOM);
  const best = r4.guesses?.[0];
  useEffect(() => { if (!r4.revealed) play('jingle'); }, [view.q, r4.revealed]);
  useGrows(view.clue, () => play('whoosh'));
  useGrows(r4.locked.length, () => play('lock'));
  useEffect(() => {
    if (!r4.revealed) return;
    if (step === 0) play('drumroll');
    if (step === 1) play('reveal');
    if (step === 2) play(best && best.pts > 0 ? 'correct' : 'wrong');
  }, [step, r4.revealed, best]);

  return (
    <div style={{ position: 'absolute', inset: 0, background: 'var(--poke-blue)', overflow: 'hidden', color: '#0a1a3a' }}>
      <div className="rays-spin" style={{ left: '33%', top: '54%', background: 'repeating-conic-gradient(var(--poke-blue) 0 7deg, var(--poke-light) 7deg 14deg)', animationDuration: '60s' }} />
      <div style={{ position: 'absolute', left: '33%', top: '54%', width: 700, height: 700, margin: '-350px 0 0 -350px', borderRadius: '50%', background: 'radial-gradient(circle, #fff7c2 0%, rgba(255,247,194,0) 65%)' }} />
      <div style={{ position: 'absolute', left: 110, top: 80, width: 600, height: 600, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {r4.photoId && (
          <div style={{ background: hidden && r4.cutout ? 'transparent' : '#fffdf6', padding: hidden && r4.cutout ? 0 : '16px 16px 64px', boxShadow: hidden && r4.cutout ? undefined : '0 20px 0 rgba(10,26,58,0.35)', position: 'relative', borderRadius: 4, animation: 'wobble 5s ease-in-out infinite' }}>
            <div style={{ overflow: 'hidden', background: '#0a1a3a' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/photo/${r4.photoId}`} alt={hidden ? `Mystery photo of ${GROOM}` : `${GROOM} in ${r4.age}`} style={{ display: 'block', maxWidth: 520, maxHeight: 480, filter, transform: hidden && !r4.cutout ? 'scale(1.08)' : 'none', transition: step >= 1 ? 'filter .35s ease, transform .35s' : 'filter 1.4s ease' }} />
            </div>
            {!hidden && r4.caption && <span className="display" style={{ position: 'absolute', left: 0, right: 0, bottom: 16, textAlign: 'center', fontSize: 28 }}>{r4.caption}</span>}
          </div>
        )}
        {r4.revealed && step === 0 && <div className="toon" style={{ position: 'absolute', fontSize: 120, animation: 'xslam .4s cubic-bezier(.2,1.3,.4,1) both' }}>It&apos;s…</div>}
        {r4.revealed && step === 1 && <div style={{ position: 'absolute', inset: -400, background: '#fff', animation: 'xfade .5s ease both', pointerEvents: 'none' }} />}
      </div>
      <div style={{ position: 'absolute', right: 56, top: 64, width: 540, transform: 'rotate(-5deg)', textAlign: 'right' }}>
        <div className="toon" style={{ fontSize: 70, lineHeight: 1, WebkitTextStroke: '10px var(--poke-ink)' }}>When&apos;s That</div>
        <div className="toon" style={{ fontSize: 136, lineHeight: 0.95, WebkitTextStroke: '11px var(--poke-ink)' }}>{GROOM}?!</div>
      </div>
      <div style={{ position: 'absolute', left: 24, top: 20, display: 'flex', gap: 10 }}>
        {Array.from({ length: view.total }).map((_, i) => <span key={i} style={{ width: i === view.q ? 30 : 12, height: 12, borderRadius: 6, background: i <= view.q ? 'var(--poke-yellow)' : 'rgba(255,255,255,0.35)' }} />)}
      </div>
      <div style={{ position: 'absolute', right: 56, bottom: 44, width: 480, display: 'flex', flexDirection: 'column', gap: 14 }}>
        {!r4.revealed ? (
          <div style={{ background: '#fffdf6', borderRadius: 24, padding: '22px 26px', display: 'flex', flexDirection: 'column', gap: 16, boxShadow: '0 8px 0 var(--poke-deep)', animation: 'screenIn .5s .3s both' }}>
            <span style={{ fontSize: 36, fontWeight: 800, lineHeight: 1.05 }}>What year is this?</span>
            <div style={{ display: 'flex', gap: 10 }}>
              {r4.participants.map((n) => {
                const on = r4.locked.includes(n);
                return <span key={n} style={{ opacity: on ? 1 : 0.3, transform: on ? 'scale(1)' : 'scale(0.9)', transition: 'all .3s' }}><Avatar view={view} name={n} size={52} ring={on ? 'var(--poke-yellow)' : undefined} /></span>;
              })}
            </div>
            {view.clue > 0 && <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--poke-ink)' }}>Clue {view.clue} of 3: sharper</span>}
          </div>
        ) : step >= 1 ? (
          <>
            <div style={{ background: 'var(--poke-yellow)', borderRadius: 24, padding: '16px 26px 20px', boxShadow: '0 8px 0 var(--poke-deep)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, animation: 'xslam .4s cubic-bezier(.2,1.3,.4,1) both' }}>
              <span style={{ fontSize: 20, fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Taken in</span>
              <div style={{ fontFamily: 'var(--toon)', fontSize: 104, lineHeight: 1, paddingTop: 6 }}>{r4.age}</div>
            </div>
            {step >= 2 && r4.guesses && r4.guesses.length > 0 && (
              <div style={{ background: '#fffdf6', borderRadius: 24, padding: 12, display: 'flex', flexWrap: 'wrap', gap: 8, boxShadow: '0 8px 0 var(--poke-deep)', animation: 'screenIn .4s both' }}>
                {r4.guesses.map((g) => (
                  <span key={g.name} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '3px 10px 3px 3px', borderRadius: 999, background: g.pts ? 'var(--poke-yellow)' : '#e9e4d6', fontSize: 17, fontWeight: 800, opacity: g.pts ? 1 : 0.75 }}>
                    <Avatar view={view} name={g.name} size={30} /> <span className="mono">{g.value}</span>{g.pts ? <span style={{ color: 'var(--red)' }}>+{g.pts}</span> : null}
                  </span>
                ))}
              </div>
            )}
            {step >= 2 && groom && (
              <div style={{ background: 'rgba(10,26,58,0.9)', color: 'var(--cream)', borderRadius: 18, padding: '12px 18px', fontSize: 18, display: 'flex', alignItems: 'center', gap: 12, animation: 'screenIn .4s .25s both' }}>
                <Avatar view={view} name={GROOM} size={36} />
                {groom.value === r4.age ? `${GROOM} knew the year of his own photo. As he should.` : `${GROOM} said ${groom.value}. Off by ${Math.abs(groom.value - r4.age!)} ${Math.abs(groom.value - r4.age!) === 1 ? 'year' : 'years'} on his own photo.`}
              </div>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}

/* ───────────── V · Mind Meld (endless) ───────────── */
const DIAL = { w: 820, h: 420, cx: 410, cy: 405, r: 390 };
const BANDS_TV = [{ within: 19, pts: 1, fill: '#ffe3a3' }, { within: 14, pts: 2, fill: '#ffb627' }, { within: 9, pts: 3, fill: '#ff7a45' }, { within: 4, pts: 4, fill: '#c2261a' }];
const dialPt = (v: number, rad = DIAL.r) => {
  const a = Math.PI * (1 - Math.max(0, Math.min(100, v)) / 100);
  return [DIAL.cx + rad * Math.cos(a), DIAL.cy - rad * Math.sin(a)] as const;
};
const wedge = (v: number, b: number) => {
  const [x1, y1] = dialPt(v - b);
  const [x2, y2] = dialPt(v + b);
  return `M ${DIAL.cx} ${DIAL.cy} L ${x1} ${y1} A ${DIAL.r} ${DIAL.r} 0 0 1 ${x2} ${y2} Z`;
};

export function TvMeld({ view }: { view: View }) {
  const r5 = view.r5!;
  // Big groups: tighter result rows so the list still fits beside the dial.
  const tight = (r5.guesses?.length ?? 0) > 10;
  const step = useSequence(`r5:${view.q}`, [1600, 3100, 4500], r5.revealed);
  const showTarget = r5.revealed && step >= 1;
  const showNeedles = r5.revealed && step >= 2;
  const showPts = r5.revealed && step >= 3;
  const best = r5.guesses?.[0];
  useGrows(r5.locked.length, () => play('lock'));
  useEffect(() => { if (!r5.revealed) play('sting'); }, [view.q, r5.revealed]);
  useEffect(() => {
    if (!r5.revealed) return;
    if (step === 0) play('drumroll');
    if (step === 1) play('reveal');
    if (step === 3) play(best && best.pts > 0 ? 'correct' : 'wrong');
  }, [step, r5.revealed, best]);

  const left = 230;
  const top = 290;
  return (
    <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(90% 80% at 50% 100%, #1d3b6e 0%, var(--night) 70%)', overflow: 'hidden' }}>
      <TopBar view={view} />
      <div style={{ position: 'absolute', left: 56, top: 96, width: 740, display: 'flex', flexDirection: 'column', gap: 6, animation: 'screenIn .5s both' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 20, fontWeight: 800, color: 'var(--marigold)' }}>
          <Avatar view={view} name={r5.giver} size={40} ring="var(--marigold)" /> {r5.giver}&apos;s clue
        </span>
        {r5.clue ? (
          <h1 style={{ fontSize: r5.clue.length > 28 ? 50 : 66, lineHeight: 1.02, fontWeight: 800, letterSpacing: '-0.02em' }}>“{r5.clue}”</h1>
        ) : (
          <h1 className="pulse" style={{ fontSize: 40, fontWeight: 700, color: 'rgba(255,243,220,0.6)' }}>Thinking of a clue…</h1>
        )}
      </div>

      <div style={{ position: 'absolute', zIndex: 2, right: 56, top: 96, width: 340, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 10 }}>
        {!showPts ? (
          <>
            <span style={{ fontSize: 16, fontWeight: 800, color: 'rgba(255,243,220,0.6)' }}>{r5.revealed ? 'The answer…' : `${r5.locked.length} locked in`}</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' }}>
              {view.players.filter((p) => p.joined && !p.away && p.name !== r5.giver).map((p) => {
                const on = r5.locked.includes(p.name);
                return <span key={p.name} style={{ opacity: on ? 1 : 0.3, transition: 'opacity .3s' }}><Avatar view={view} name={p.name} size={46} ring={on ? 'var(--marigold)' : undefined} /></span>;
              })}
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: tight ? 3 : 5, alignItems: 'stretch', width: '100%', animation: 'screenIn .4s both' }}>
            <span style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 800, color: 'rgba(255,243,220,0.6)', padding: '0 14px 0 44px' }}><span>Answer: {r5.target}</span><span>said · pts</span></span>
            {(r5.guesses ?? []).map((g) => (
              <span key={g.name} style={{ display: 'flex', alignItems: 'center', gap: 10, background: g.pts > 0 ? 'rgba(255,182,39,0.18)' : 'rgba(255,243,220,0.07)', borderRadius: 999, padding: tight ? '1px 12px 1px 2px' : '3px 14px 3px 3px', fontSize: tight ? 15 : 18, fontWeight: 800, opacity: g.pts > 0 ? 1 : 0.7 }}>
                <Avatar view={view} name={g.name} size={tight ? 22 : 30} /> <span style={{ flexGrow: 1 }}>{g.name}</span>
                <span className="mono" style={{ fontSize: tight ? 15 : 17 }}>{g.value}</span>
                <span className="display" style={{ width: 34, textAlign: 'right', color: g.pts > 0 ? 'var(--marigold)' : 'rgba(255,243,220,0.5)' }}>{g.pts > 0 ? `+${g.pts}` : '0'}</span>
              </span>
            ))}
            {r5.guesses && r5.guesses.every((g) => g.pts === 0) && <span style={{ fontSize: 22, fontWeight: 800, color: 'var(--salmon)', textAlign: 'right' }}>Nobody read their mind.</span>}
            <span style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--marigold)', color: 'var(--night)', borderRadius: 999, padding: '4px 16px 4px 4px', fontSize: 20, fontWeight: 800 }}>
              <Avatar view={view} name={r5.giver} size={36} /> <span style={{ flexGrow: 1 }}>{r5.giver} (clue)</span><span className="display">+{r5.giverPts ?? 0}</span>
            </span>
          </div>
        )}
      </div>

      <svg width={DIAL.w} height={DIAL.h} style={{ position: 'absolute', left, top, overflow: 'visible' }} aria-hidden="true">
        <defs>
          <linearGradient id="meld" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#ff5e3a" /><stop offset="0.5" stopColor="#8E3FB8" /><stop offset="1" stopColor="#2456B5" />
          </linearGradient>
        </defs>
        <path d={`M ${DIAL.cx - DIAL.r - 16} ${DIAL.cy} A ${DIAL.r + 16} ${DIAL.r + 16} 0 0 1 ${DIAL.cx + DIAL.r + 16} ${DIAL.cy} Z`} fill="#0a1426" />
        <path d={`M ${DIAL.cx - DIAL.r} ${DIAL.cy} A ${DIAL.r} ${DIAL.r} 0 0 1 ${DIAL.cx + DIAL.r} ${DIAL.cy} Z`} fill="url(#meld)" opacity={showTarget ? 0.35 : 0.9} style={{ transition: 'opacity .6s' }} />
        {Array.from({ length: 21 }, (_, i) => i * 5).map((v) => {
          const [x1, y1] = dialPt(v, DIAL.r - (v % 25 ? 14 : 26));
          const [x2, y2] = dialPt(v, DIAL.r);
          return <line key={v} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(255,243,220,0.5)" strokeWidth={v % 25 ? 2 : 4} />;
        })}
        {showTarget && r5.target !== null && (
          <g style={{ animation: 'screenIn .5s both' }}>
            {BANDS_TV.map((b) => <path key={b.pts} d={wedge(r5.target!, b.within)} fill={b.fill} stroke="#0a1426" strokeWidth={2} />)}
            {BANDS_TV.map((b) => {
              const [x, y] = dialPt(r5.target! + (b.within - 2.5) * (b.pts === 4 ? 0 : 1), DIAL.r - 40);
              return b.pts === 4 ? null : <text key={b.pts} x={x} y={y} textAnchor="middle" fontSize={22} fontWeight={900} fill="#0a1426">{b.pts}</text>;
            })}
            {(() => { const [x, y] = dialPt(r5.target!, DIAL.r - 40); return <text x={x} y={y} textAnchor="middle" fontSize={24} fontWeight={900} fill="#fff">4</text>; })()}
          </g>
        )}
        {showNeedles && (r5.guesses ?? []).map((g, i) => {
          const [x, y] = dialPt(g.value, DIAL.r * (0.86 - (i % 3) * 0.12));
          return <line key={g.name} x1={DIAL.cx} y1={DIAL.cy} x2={x} y2={y} stroke="var(--cream)" strokeWidth={4} strokeLinecap="round" style={{ animation: `screenIn .4s ${i * 0.12}s both` }} />;
        })}
        {!r5.revealed && (
          <line x1={DIAL.cx} y1={DIAL.cy} x2={DIAL.cx} y2={DIAL.cy - DIAL.r + 30} stroke="rgba(255,243,220,0.8)" strokeWidth={8} strokeLinecap="round" style={{ transformOrigin: `${DIAL.cx}px ${DIAL.cy}px`, animation: 'meldSwing 3.2s ease-in-out infinite alternate' }} />
        )}
        <circle cx={DIAL.cx} cy={DIAL.cy} r={30} fill="var(--marigold)" stroke="#0a1426" strokeWidth={6} />
      </svg>
      {showNeedles && (r5.guesses ?? []).map((g, i) => {
        const [x, y] = dialPt(g.value, DIAL.r * (0.86 - (i % 3) * 0.12));
        return <span key={g.name} style={{ position: 'absolute', left: left + x - 24, top: top + y - 24, animation: `xslam .35s ${i * 0.12}s cubic-bezier(.2,1.3,.4,1) both` }}><Avatar view={view} name={g.name} size={48} ring={g.pts > 0 ? 'var(--marigold)' : '#0a1426'} /></span>;
      })}
      {r5.revealed && step === 0 && <div className="display" style={{ position: 'absolute', left: 0, right: 0, top: 470, textAlign: 'center', fontSize: 90, animation: 'xslam .4s cubic-bezier(.2,1.3,.4,1) both' }}>Where is it…</div>}

      <span style={{ position: 'absolute', left: 40, bottom: 26, maxWidth: 230, padding: '10px 18px', borderRadius: 18, background: '#ff5e3a', color: '#fff', fontSize: 24, fontWeight: 800, lineHeight: 1.1, boxShadow: '0 6px 0 #a8321a' }}>← {r5.left}</span>
      <span style={{ position: 'absolute', right: 40, bottom: 26, maxWidth: 230, padding: '10px 18px', borderRadius: 18, background: '#2456B5', color: '#fff', fontSize: 24, fontWeight: 800, lineHeight: 1.1, textAlign: 'right', boxShadow: '0 6px 0 #12306e' }}>{r5.right} →</span>
    </div>
  );
}

/* ───────────── VI · The Den (endless) ───────────── */
export function TvDen({ view }: { view: View }) {
  const r6 = view.r6!;
  const step = useSequence(`r6:${view.q}`, [1600, 3000], r6.revealed);
  const showNum = r6.revealed && step >= 1;
  const showPts = r6.revealed && step >= 2;
  useEffect(() => { if (!r6.revealed) play('sting'); }, [view.q, r6.revealed]);
  const wasLocked = useRef(r6.locked);
  useEffect(() => { if (r6.locked && !wasLocked.current) play('lock'); wasLocked.current = r6.locked; }, [r6.locked]);
  useEffect(() => {
    if (!r6.revealed) return;
    if (step === 0) play('drumroll');
    if (step === 1) play('reveal');
    if (step === 2) play(r6.pts ? 'correct' : 'wrong');
  }, [step, r6.revealed, r6.pts]);
  const X0 = 120;
  const XW = 1040;
  const x = (n: number) => X0 + ((n - 1) / 99) * XW;

  return (
    <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(80% 70% at 50% 30%, #3b1d12 0%, #140906 75%)', overflow: 'hidden' }}>
      <TopBar view={view} />
      <div style={{ position: 'absolute', left: 56, top: 100, display: 'flex', alignItems: 'center', gap: 22, animation: 'screenIn .5s both' }}>
        <span style={{ position: 'relative' }}>
          <Avatar view={view} name={r6.den} size={120} ring="var(--marigold)" />
          <span className="stamp" style={{ position: 'absolute', left: -10, bottom: -6, background: 'var(--coral)', color: '#fff', fontWeight: 900, fontSize: 16, padding: '2px 8px', borderRadius: 6 }}>IN THE DEN</span>
        </span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 22, fontWeight: 800, color: 'var(--marigold)' }}>{r6.den} is in the den</span>
          <span style={{ fontSize: 18, color: 'rgba(255,243,220,0.7)' }}>Everyone else: one hint each, out loud. No numbers!</span>
        </div>
      </div>
      <div style={{ position: 'absolute', left: 56, right: 56, top: 260, textAlign: 'center', animation: 'screenIn .5s .15s both' }}>
        <span style={{ fontSize: 18, fontWeight: 800, letterSpacing: '0.12em', color: 'rgba(255,243,220,0.6)' }}>THE TOPIC</span>
        <h1 style={{ fontSize: r6.domain.length > 24 ? 58 : 72, fontWeight: 800, lineHeight: 1.02, letterSpacing: '-0.02em' }}>{r6.domain}</h1>
      </div>

      <div style={{ position: 'absolute', left: 0, right: 0, top: 470 }}>
        <div style={{ position: 'absolute', left: X0, width: XW, top: 0, height: 18, borderRadius: 9, background: 'linear-gradient(90deg, #ffe3a3, #ff7a45, #c2261a)' }} />
        {[1, 25, 50, 75, 100].map((n) => <span key={n} className="mono" style={{ position: 'absolute', left: x(n) - 20, width: 40, textAlign: 'center', top: 26, fontSize: 16, color: 'rgba(255,243,220,0.6)' }}>{n}</span>)}
        <span style={{ position: 'absolute', left: X0 - 20, top: 128, maxWidth: 380, fontSize: 22, fontWeight: 800 }}>1 = {r6.low}</span>
        <span style={{ position: 'absolute', right: 1280 - X0 - XW - 20, top: 128, maxWidth: 380, fontSize: 22, fontWeight: 800, textAlign: 'right' }}>100 = {r6.high}</span>
        {showNum && r6.number !== null && (
          <div style={{ position: 'absolute', left: x(r6.number) - 70, width: 140, top: -112, display: 'flex', flexDirection: 'column', alignItems: 'center', animation: 'xslam .4s cubic-bezier(.2,1.3,.4,1) both' }}>
            <span className="display" style={{ fontSize: 76, lineHeight: 1, color: 'var(--marigold)' }}>{r6.number}</span>
            <span style={{ width: 6, height: 40, background: 'var(--marigold)', borderRadius: 3 }} />
          </div>
        )}
        {showNum && r6.guess !== null && (
          <div style={{ position: 'absolute', left: x(r6.guess) - 30, top: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', animation: 'screenIn .4s .3s both' }}>
            <span style={{ width: 4, height: 18, background: 'var(--cream)' }} />
            <Avatar view={view} name={r6.den} size={56} ring="var(--cream)" />
            <span className="mono" style={{ fontSize: 20, fontWeight: 800 }}>{r6.guess}</span>
          </div>
        )}
      </div>

      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 40, display: 'flex', justifyContent: 'center' }}>
        {!r6.revealed ? (
          <span className={r6.locked ? '' : 'pulse'} style={{ fontSize: 26, fontWeight: 800, padding: '10px 26px', borderRadius: 999, background: r6.locked ? 'var(--marigold)' : 'rgba(255,243,220,0.1)', color: r6.locked ? 'var(--night)' : 'var(--cream)' }}>
            {r6.locked ? `${r6.den} has locked a guess` : `${r6.den} is listening…`}
          </span>
        ) : step === 0 ? (
          <span className="display" style={{ fontSize: 64, animation: 'xslam .4s cubic-bezier(.2,1.3,.4,1) both' }}>The number was…</span>
        ) : showPts ? (
          <span style={{ fontSize: 30, fontWeight: 800, padding: '10px 28px', borderRadius: 999, background: r6.pts ? 'var(--marigold)' : 'var(--red)', color: r6.pts ? 'var(--night)' : '#fff', animation: 'screenIn .4s both' }}>
            {r6.guess === null ? 'No guess' : r6.guess === r6.number ? `Bang on! ${r6.den} +${r6.pts}` : `${r6.den} said ${r6.guess}, off by ${Math.abs(r6.guess - (r6.number ?? 0))}${r6.pts ? `: +${r6.pts}` : '. No points.'}`}
          </span>
        ) : null}
      </div>
    </div>
  );
}
