'use client';
import { GROOM } from '@/lib/types';
import { useEffect, useState } from 'react';
import type { View } from '@/lib/view';
import { buzz } from '@/lib/selfie';
import { useCountdown } from '@/lib/client';
import { PhoneProps, PhoneTop, Waiting } from './common';

function Board({ view }: { view: View }) {
  const r1 = view.r1!;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {r1.tiles.map((t) => (
        <div key={t.rank} style={{ display: 'flex', alignItems: 'center', gap: 10, height: 42, padding: '0 12px', borderRadius: 10, background: t.text ? (t.by ? 'var(--cream)' : '#3a4a66') : 'var(--panel)', color: t.text && t.by ? 'var(--night)' : 'var(--cream)' }}>
          <span className="mono" style={{ color: t.text && t.by ? '#6b5a3a' : 'var(--marigold)', width: 18 }}>{t.rank}</span>
          <span style={{ flexGrow: 1, fontWeight: 700 }}>{t.text ?? '· · ·'}</span>
          {t.by && <span className="mono" style={{ fontSize: 12 }}>{t.bonus ? '⚡ ' : ''}{t.by}</span>}
        </div>
      ))}
    </div>
  );
}

export function R1Player({ view, act, busy }: PhoneProps) {
  const r1 = view.r1!;
  const [guess, setGuess] = useState('');
  if (!r1.groomLocked) return <Waiting view={view} title={`${GROOM} is ranking…`} sub={r1.prompt} />;
  const mineJudged = r1.log.find((l) => l.name === view.me);
  const myTurn = r1.turn === view.me;
  return (
    <>
      <PhoneTop view={view} />
      {myTurn ? (
        <div className="card-gold pop">
          <div className="display" style={{ fontSize: 42, lineHeight: 1 }}>Your turn!</div>
          <div style={{ fontSize: 15, marginTop: 4 }}>Everyone&apos;s watching the TV. No pressure.</div>
        </div>
      ) : r1.pending?.name === view.me ? (
        <div className="card-gold"><div style={{ fontWeight: 800, fontSize: 20 }}>{GROOM} is judging “{r1.pending.guess}”…</div></div>
      ) : mineJudged ? (
        <div className="card" style={{ fontWeight: 800, fontSize: 20, color: mineJudged.result === 'strike' ? 'var(--salmon)' : 'var(--mint)' }}>
          {mineJudged.result === 'strike' ? `Strike. “${mineJudged.guess}” isn’t on his list.` : mineJudged.result === 'skip' ? 'Skipped.' : mineJudged.result === 'funny' ? `😂 Not on his list, but he loved “${mineJudged.guess}”: +1` : `#${mineJudged.result}! “${mineJudged.guess}”: +${7 - (mineJudged.result as number)}${mineJudged.funny ? ' and +1 😂' : ''}`}
        </div>
      ) : (
        <div className="card" style={{ fontSize: 17 }}>
          {r1.pending ? <>{GROOM} is judging <b>{r1.pending.name}</b>&apos;s guess…</> : r1.turn ? <>Up now: <b>{r1.turn}</b></> : 'Prompt complete.'}
        </div>
      )}
      <h1 style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.15 }}>{r1.prompt}</h1>
      {myTurn && (
        <form
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          onSubmit={async (e) => { e.preventDefault(); if (await act('r1Guess', { guess })) { setGuess(''); buzz(); } }}
        >
          <label htmlFor="g" className="sr">Your guess</label>
          <input id="g" className="field" autoFocus autoComplete="off" maxLength={60} value={guess} onChange={(e) => setGuess(e.target.value)} placeholder="Type one of his top 6" />
          <button className="btn btn-coral" disabled={busy || !guess.trim()}>Send to the groom</button>
        </form>
      )}
      {r1.bonus && !r1.revealed && <BonusBox view={view} act={act} busy={busy} />}
      <Board view={view} />
      {r1.log.some((l) => l.result === 'strike') && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {r1.log.filter((l) => l.result === 'strike').map((l) => (
            <span key={l.name} className="chip" style={{ color: 'var(--salmon)', textDecoration: 'line-through' }}>{l.guess} ({l.name})</span>
          ))}
        </div>
      )}
    </>
  );
}

function BonusBox({ view, act, busy }: PhoneProps) {
  const r1 = view.r1!;
  const [guess, setGuess] = useState('');
  const full = r1.tiles.every((t) => t.by);
  const mine = r1.bonusLog.filter((l) => l.name === view.me).at(-1);
  const left = useCountdown(r1.bonusEndsIn, r1.bonusEndsIn !== null);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, background: 'var(--marigold)', color: 'var(--night)', borderRadius: 18, padding: 16 }}>
      <div className="display" style={{ fontSize: 30, lineHeight: 1 }}>⚡ Bonus: fastest finger{left !== null ? ` · ${left}s` : ''}</div>
      <div style={{ fontSize: 15, fontWeight: 700 }}>Anyone can guess. First right answer wins the tile, for half points.</div>
      {full ? (
        <div style={{ fontWeight: 800 }}>Board complete!</div>
      ) : r1.myBonusPending ? (
        <div style={{ fontWeight: 800, fontSize: 18 }}>{GROOM} is judging “{r1.myBonusPending}”…</div>
      ) : (
        <form style={{ display: 'flex', flexDirection: 'column', gap: 8 }} onSubmit={async (e) => { e.preventDefault(); if (await act('r1BonusGuess', { guess })) { setGuess(''); buzz(); } }}>
          <label htmlFor="bg" className="sr">Bonus guess</label>
          <input id="bg" className="field" autoComplete="off" maxLength={60} value={guess} onChange={(e) => setGuess(e.target.value)} placeholder="Quick, type a guess" />
          <button className="btn" style={{ background: 'var(--night)', color: 'var(--marigold)' }} disabled={busy || !guess.trim()}>Send it</button>
        </form>
      )}
      {mine && (
        <div style={{ fontWeight: 800, fontSize: 16 }}>
          Your last: “{mine.guess}”: {typeof mine.result === 'number' ? `#${mine.result}! +${mine.pts}` : mine.result === 'late' ? 'right, but someone beat you to it' : mine.funny ? 'not on his list, but 😂 +1' : 'not on his list'}
        </div>
      )}
    </div>
  );
}

export function R1Groom({ view, act, busy }: PhoneProps) {
  const r1 = view.r1!;
  const store = `uq_g1_${view.q}`;
  const [list, setList] = useState<string[]>(['', '', '', '', '', '']);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(store) ?? 'null');
      if (Array.isArray(saved) && saved.length === 6 && saved.some((x) => x)) setList(saved);
      else setList(r1.groomDraft?.length === 6 ? [...r1.groomDraft] : ['', '', '', '', '', '']);
    } catch {}
  }, [store, r1.groomDraft]);
  const update = (next: string[]) => { setList(next); try { localStorage.setItem(store, JSON.stringify(next)); } catch {} };
  const [funny, setFunny] = useState(false);
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j > 5) return; const n = [...list]; [n[i], n[j]] = [n[j], n[i]]; update(n); };

  if (!r1.groomLocked) {
    const filled = list.filter((x) => x.trim()).length;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, flexGrow: 1 }}>
        <PhoneTop view={view} dark label={`Groom portal · Prompt ${view.q + 1}/${view.total}`} />
        <h1 style={{ fontSize: 27, fontWeight: 800, lineHeight: 1.12 }}>{r1.prompt}</h1>
        <p style={{ fontSize: 15 }}>{r1.groomDraft ? 'Pre-filled from your answer sheet. Check it, tweak it, lock it.' : 'Rank your real top 6. #1 is worth 6 points to whoever guesses it. The boys can’t see this.'}</p>
        <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {list.map((v, i) => (
            <li key={i} className="slot">
              <span className="slot-n">{i + 1}</span>
              <label htmlFor={`s${i}`} className="sr">Answer {i + 1}</label>
              <input id={`s${i}`} value={v} maxLength={40} placeholder={`Your #${i + 1}`} onChange={(e) => { const n = [...list]; n[i] = e.target.value; update(n); }} />
              <button type="button" aria-label={`Move ${i + 1} up`} onClick={() => move(i, -1)} disabled={i === 0}>↑</button>
              <button type="button" aria-label={`Move ${i + 1} down`} onClick={() => move(i, 1)} disabled={i === 5}>↓</button>
            </li>
          ))}
        </ol>
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ textAlign: 'center', fontSize: 14 }}>{filled} of 6 filled</span>
          <button className="btn" style={{ background: 'var(--night)', color: 'var(--marigold)', boxShadow: '0 6px 0 #000' }} disabled={busy || filled < 6} onClick={() => act('g1Lock', { answers: list })}>
            Lock my answers
          </button>
        </div>
      </div>
    );
  }

  if (r1.pending) {
    const p = r1.pending;
    const judge = (match: number) => act('g1Judge', { name: p.name, match, funny, ...(p.id ? { id: p.id } : {}) }).then((ok) => { if (ok) setFunny(false); });
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, flexGrow: 1 }}>
        <PhoneTop view={view} dark label="Groom portal · Judge" />
        <div className="pop" style={{ background: 'var(--night)', color: 'var(--cream)', borderRadius: 20, padding: 20 }}>
          <div className="kicker">{p.id ? '⚡ Bonus · ' : ''}{p.name} guessed</div>
          <div className="display" style={{ fontSize: 38, lineHeight: 1.05, overflowWrap: 'anywhere' }}>“{p.guess}”</div>
        </div>
        <button type="button" className="btn btn-sm" aria-pressed={funny} disabled={busy || (!funny && r1.funnyLeft === 0)} onClick={() => setFunny((f) => !f)} style={{ background: funny ? 'var(--marigold)' : '#fff', color: 'var(--night)', boxShadow: funny ? 'inset 0 0 0 3px var(--night)' : undefined }}>
          {funny ? '😂 Funny: +1 on' : r1.funnyLeft === 0 ? '😂 No funny points left this prompt' : `😂 That’s funny (+1) · ${r1.funnyLeft} left`}
        </button>
        <span style={{ fontSize: 18, fontWeight: 800 }}>Does it match one of yours?</span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {r1.tiles.map((t) => {
            const taken = !!t.by;
            return (
              <button key={t.rank} type="button" className="slot" disabled={taken || busy} style={{ border: 0, padding: 0, textAlign: 'left' }} onClick={() => judge(t.rank)}>
                <span className="slot-n">{t.rank}</span>
                <span style={{ flexGrow: 1, fontSize: 18, fontWeight: 700 }}>{t.text}</span>
                <span className="mono" style={{ fontSize: 13, paddingRight: 14 }}>{taken ? 'ON BOARD' : `+${p.id ? Math.ceil(t.pts / 2) : t.pts}`}</span>
              </button>
            );
          })}
        </div>
        <button className="btn btn-red" style={{ marginTop: 'auto', ...(funny ? { background: 'var(--marigold)', color: 'var(--night)' } : {}) }} disabled={busy} onClick={() => judge(0)}>
          {funny ? '😂 Not on my list, but funny: +1' : p.id ? '✕ Not on my list' : '✕ Not on my list: strike'}
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, flexGrow: 1 }}>
      <PhoneTop view={view} dark label="Groom portal" />
      <div style={{ background: 'var(--night)', color: 'var(--cream)', borderRadius: 20, padding: 18, fontSize: 18 }}>
        {r1.revealed ? 'All guesses are in. Enjoy the reveal.' : r1.bonus ? '⚡ Bonus round: waiting for the boys’ guesses…' : r1.done ? 'All guesses are in. Enjoy the reveal.' : <>Waiting for <b>{r1.turn}</b> to guess…</>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {r1.tiles.map((t) => (
          <div key={t.rank} className="slot">
            <span className="slot-n">{t.rank}</span>
            <span style={{ flexGrow: 1, fontSize: 17, fontWeight: 700 }}>{t.text}</span>
            <span className="mono" style={{ fontSize: 12, paddingRight: 12 }}>{t.by ?? ''}</span>
          </div>
        ))}
      </div>
      {!r1.revealed && (r1.log.filter((l) => l.result !== 'skip').length > 0 || r1.bonusLog.length > 0) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 14, fontWeight: 700 }}>Your rulings (tap to undo)</span>
          {r1.log.filter((l) => l.result !== 'skip').map((l) => (
            <button key={l.name} type="button" className="btn btn-sm" style={{ background: '#fff', color: 'var(--night)', justifyContent: 'space-between' }} disabled={busy} onClick={() => act('g1Unjudge', { name: l.name })}>
              <span>{l.name}: “{l.guess}”</span>
              <span className="mono">{l.result === 'strike' ? '✕' : l.result === 'funny' ? '😂' : `#${l.result}${l.funny ? ' 😂' : ''}`} · undo</span>
            </button>
          ))}
          {r1.bonusLog.map((l) => (
            <button key={l.id} type="button" className="btn btn-sm" style={{ background: '#fff', color: 'var(--night)', justifyContent: 'space-between' }} disabled={busy} onClick={() => act('g1Unjudge', { id: l.id })}>
              <span>⚡ {l.name}: “{l.guess}”</span>
              <span className="mono">{typeof l.result === 'number' ? `#${l.result}` : l.result === 'late' ? 'late' : '✕'}{l.funny ? ' 😂' : ''} · undo</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
