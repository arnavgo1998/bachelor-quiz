'use client';
import { CALL_WHO, PARTY } from '@/party.config';
import { useEffect, useState } from 'react';
import { ROMAN, ROUND_NAMES } from '@/lib/client';
import { GROOM } from '@/lib/types';
import type { View } from '@/lib/view';
import { Avatar, GlassIcon, PhoneIcon } from '../ui';

type Act = (type: string, payload?: Record<string, unknown>) => Promise<boolean>;

function primary(view: View): { label: string; hint?: string } {
  const r = view.round;
  const last = view.q + 1 >= view.total;
  switch (view.stage) {
    case 'lobby': return { label: 'Start the quiz' };
    case 'intro': if (r === 5) return { label: 'Start Mind Meld' };
      if (r === 6) return { label: 'Start The Den' };
      return view.total ? { label: `Start round ${ROMAN[r]}` } : { label: `Skip round ${ROMAN[r]} (empty)` };
    case 'question':
      if (r === 6) return { label: 'Reveal the number', hint: view.r6?.locked ? undefined : `Waiting for ${view.r6?.den ?? 'the den'} to lock a guess` };
      if (r === 5) return { label: 'Reveal the dial', hint: view.r5?.clue ? undefined : `No clue typed yet. ${view.r5?.giver ?? ''} can also say it out loud.` };
      if (r === 1 && view.r1 && !view.r1.groomLocked) return { label: 'Reveal the board', hint: `Waiting for ${GROOM} to lock his top 6` };
      if (r === 1 && view.r1 && !view.r1.done) return { label: 'Reveal the rest now', hint: 'Not everyone has guessed yet' };
      if (r === 2 && view.r2 && !view.r2.groomLocked) return { label: 'Reveal', hint: `Waiting for ${GROOM}’s real number` };
      if (r === 1 && view.r1?.bonus) return { label: 'End the bonus: reveal the rest', hint: 'Bonus is on. First right answer wins the tile, half points.' };
      return { label: r === 1 ? 'Reveal the rest' : 'Reveal' };
    case 'reveal': if (r === 5 || r === 6) return { label: 'Next turn' };
      return { label: last ? `Round ${ROMAN[r]} scores` : `Next ${r === 4 ? 'photo' : r === 1 ? 'prompt' : 'question'}` };
    case 'scores': return { label: view.nextRound ? `Start round ${ROMAN[view.nextRound]}` : 'Final results' };
    default: return { label: 'That’s a wrap' };
  }
}

function Waiting({ view }: { view: View }) {
  let of: string[] = [];
  let done: string[] = [];
  if (view.r2) { of = view.players.filter((x) => x.name !== GROOM).map((x) => x.name); done = view.r2.locked; }
  if (view.r3) { of = view.r3.statuses.filter((s) => s.status === 'climbing').map((s) => s.name); done = view.r3.locked.filter((n) => of.includes(n)); }
  if (view.r4) { of = view.r4.participants; done = view.r4.locked; }
  if (view.r5) { of = view.players.filter((x) => x.joined && x.name !== view.r5!.giver).map((x) => x.name); done = view.r5.locked; }
  of = of.filter((n) => !view.players.find((p) => p.name === n)?.away);
  if (!of.length || view.stage !== 'question') return null;
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      {of.map((n) => <span key={n} style={{ opacity: done.includes(n) ? 1 : 0.3 }}><Avatar view={view} name={n} size={30} ring={done.includes(n) ? 'var(--green)' : undefined} /></span>)}
      <span className="muted" style={{ fontSize: 13 }}>{done.length}/{of.length} locked</span>
    </div>
  );
}

export function ShowPanel({ view, act, busy }: { view: View; act: Act; busy: boolean }) {
  const p = primary(view);
  const r = view.round;
  const live = view.stage === 'question' || view.stage === 'reveal';
  const qm = r === 3 || r === 4 ? view.sitOut[r] : null;
  const [vol, setVol] = useState(view.volume);
  const now = live ? view.r1?.prompt ?? view.r2?.question ?? view.r3?.question ?? (view.r4 ? `Photo ${view.q + 1}` : view.r6 ? `${view.r6.domain} · ${view.r6.den} is in the den` : view.r5 ? `${view.r5.left} ↔ ${view.r5.right} · ${view.r5.giver} gives the clue${view.r5.clue ? `: “${view.r5.clue}”` : ''}` : '') : view.stage === 'intro' ? ROUND_NAMES[r] : view.stage === 'lobby' ? `${view.players.filter((x) => x.joined).length} of ${view.players.length} have joined` : `Leader: ${view.scores.rows[0]?.name ?? '—'}`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="section" style={{ gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 800, color: 'var(--marigold)' }}>
          <span>{view.stage === 'lobby' ? 'Lobby' : view.stage === 'final' ? 'Final' : `Round ${ROMAN[r]} · ${live ? (r >= 5 ? `turn ${view.q + 1}` : `${view.q + 1} of ${view.total}`) : view.stage}`}</span>
          <span style={{ color: 'var(--mint)' }}>● on the TV</span>
        </div>
        <div style={{ fontSize: 20, fontWeight: 800, lineHeight: 1.2 }}>{now}</div>
        {live && view.r1 && <div className="muted" style={{ fontSize: 15 }}>{view.r1.pending ? `${GROOM} is judging ${view.r1.pending.name}` : view.r1.turn ? `${view.r1.turn}’s turn` : view.r1.groomLocked ? 'All guesses in' : `${GROOM} is ranking`}</div>}
        {live && view.r2 && <div className="muted" style={{ fontSize: 15 }}>{view.r2.groomLocked ? `${GROOM} has locked the real number` : `Waiting for ${GROOM}’s number`}</div>}
        <Waiting view={view} />
      </div>

      {(r === 3 || r === 4) && view.stage !== 'lobby' && view.stage !== 'final' && (
        <label className="section" style={{ gap: 8, background: qm ? 'rgba(255,182,39,0.12)' : 'var(--panel)', boxShadow: qm ? 'inset 0 0 0 2px var(--marigold)' : undefined }}>
          <span style={{ fontWeight: 800 }}>Quizmaster this round (sits out, gets the average)</span>
          <select className="field" style={{ height: 50, fontSize: 18 }} value={qm ?? ''} onChange={(e) => act('sitOut', { round: r, name: e.target.value || null })}>
            <option value="">Nobody, everyone plays</option>
            {view.players.filter((x) => x.name !== GROOM).map((x) => <option key={x.name} value={x.name}>{x.name}</option>)}
          </select>
          <span className="muted" style={{ fontSize: 13 }}>{GROOM} plays this round.</span>
        </label>
      )}

      {(r === 5 || view.stage === 'final' || view.stage === 'scores') && view.stage !== 'lobby' && (
        <div className="section" style={{ gap: 8, boxShadow: 'inset 0 0 0 2px var(--marigold)' }}>
          <span style={{ fontWeight: 800 }}>V · Mind Meld (never ends)</span>
          <div className="segmented" role="group" aria-label="Who gives the clues">
            <button type="button" aria-pressed={view.r5Mode !== 'all'} onClick={() => act('r5Mode', { mode: 'groom' })}>{GROOM} gives clues</button>
            <button type="button" aria-pressed={view.r5Mode === 'all'} onClick={() => act('r5Mode', { mode: 'all' })}>Everyone takes turns</button>
          </div>
          <span className="muted" style={{ fontSize: 13 }}>A switch kicks in from the next turn.</span>
          {(r !== 5 || view.stage === 'final') && <button className="btn btn-sm" style={{ background: 'var(--marigold)', color: 'var(--night)' }} disabled={busy} onClick={() => act('goto', { round: 5 })}>Play Mind Meld</button>}
          {r === 5 && view.stage !== 'final' && <button className="btn btn-dark btn-sm" disabled={busy} onClick={() => act('r5End')}>End Mind Meld → final standings</button>}
        </div>
      )}

      {(r === 6 || view.stage === 'final' || view.stage === 'scores') && view.stage !== 'lobby' && (
        <div className="section" style={{ gap: 8, boxShadow: 'inset 0 0 0 2px var(--coral)' }}>
          <span style={{ fontWeight: 800 }}>VI · The Den (never ends)</span>
          <span className="muted" style={{ fontSize: 13 }}>Everyone takes a turn in the den. The den guesses on their phone.</span>
          {(r !== 6 || view.stage === 'final') && <button className="btn btn-sm" style={{ background: 'var(--coral)', color: '#fff' }} disabled={busy} onClick={() => act('goto', { round: 6 })}>Play The Den</button>}
          {r === 6 && view.stage !== 'final' && <button className="btn btn-dark btn-sm" disabled={busy} onClick={() => act('r5End')}>End The Den → final standings</button>}
        </div>
      )}

      <button className="btn btn-coral" style={{ height: 76, fontSize: 23 }} disabled={busy || view.stage === 'final'} onClick={() => act('advance')}>{p.label}</button>
      {p.hint && <span className="muted" style={{ fontSize: 14, textAlign: 'center', marginTop: -6 }}>{p.hint}</span>}
      {view.stage === 'intro' && view.total > 0 && (
        <>
          <button className="btn btn-dark btn-sm" disabled={busy} onClick={() => act('skipRound')}>
            Skip round {ROMAN[r]} for now → {view.nextRound ? `round ${ROMAN[view.nextRound]}` : 'final results'}
          </button>
          <span className="muted" style={{ fontSize: 13, textAlign: 'center', marginTop: -6 }}>Play it later from Jump to… at the bottom.</span>
        </>
      )}

      <AutoBox view={view} act={act} busy={busy} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
        <button className="btn btn-dark btn-sm" disabled={busy} onClick={() => act('undo')}>↶ Undo</button>
        <button className="btn btn-dark btn-sm" disabled={busy} onClick={() => act('overlay')}>{view.overlay === 'scores' ? 'Hide scores' : 'Scores on TV'}</button>
        {r === 1 && view.stage === 'question' && view.r1?.canBonus && (
          <button className="btn btn-sm" style={{ gridColumn: 'span 2', background: 'var(--marigold)', color: 'var(--night)', height: 60, fontSize: 18 }} disabled={busy} onClick={() => act('r1Bonus')}>⚡ Bonus: go again (fastest finger)</button>
        )}
        {r === 1 && view.stage === 'question' && !view.r1?.done && <button className="btn btn-dark btn-sm" style={{ gridColumn: 'span 2' }} disabled={busy} onClick={() => act('skip')}>Skip this turn (no strike)</button>}
        {r === 3 && view.stage === 'question' && (
          <button className="btn btn-sm" style={{ gridColumn: 'span 2', background: 'transparent', color: 'var(--gold)', boxShadow: 'inset 0 0 0 2px var(--gold)' }} disabled={busy || view.partnerCall === 'used'} onClick={() => act('partnerCall', { on: view.partnerCall === 'unused' })}>
            <PhoneIcon color="var(--gold)" size={18} /> {view.partnerCall === 'unused' ? `Call ${CALL_WHO}` : view.partnerCall === 'calling' ? 'End the call' : `${CALL_WHO} already called`}
          </button>
        )}
        {r === 6 && view.stage === 'question' && view.r6 && <button className="btn btn-dark btn-sm" style={{ gridColumn: 'span 2' }} disabled={busy} onClick={() => act('skipPerson')}>Skip {view.r6.den} → next person in the den</button>}
        {r === 5 && view.stage === 'question' && view.r5 && <button className="btn btn-dark btn-sm" style={{ gridColumn: 'span 2' }} disabled={busy} onClick={() => act('skipPerson')}>Skip {view.r5.giver} → next clue giver</button>}
        {r === 4 && view.stage === 'question' && <button className="btn btn-dark btn-sm" style={{ gridColumn: 'span 2' }} disabled={busy || view.clue >= 3} onClick={() => act('clue')}>Sharpen the photo · clue {view.clue}/3</button>}
      </div>

      <div className="section" style={{ gap: 10 }}>
        <span style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}><GlassIcon /> Drinking</span>
        <div className="segmented" role="group" aria-label="Drinking mode">
          {(['off', 'sips', 'shots'] as const).map((l) => (
            <button key={l} type="button" aria-pressed={view.drink === l} onClick={() => act('drink', { level: l })} style={view.drink === l && l !== 'off' ? { background: 'var(--red)', color: '#fff' } : undefined}>
              {l === 'off' ? 'Off' : l === 'sips' ? 'Sips' : 'Shots'}
            </button>
          ))}
        </div>
        <span style={{ fontWeight: 800, marginTop: 6 }}>TV sound</span>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <button className="btn btn-dark btn-sm" style={{ width: 84 }} onClick={() => { const v = vol > 0 ? 0 : 0.8; setVol(v); act('volume', { volume: v }); }}>{vol > 0 ? 'Mute' : 'Unmute'}</button>
          <input type="range" min={0} max={1} step={0.05} value={vol} onChange={(e) => setVol(Number(e.target.value))} onPointerUp={() => act('volume', { volume: vol })} onKeyUp={() => act('volume', { volume: vol })} style={{ flexGrow: 1, accentColor: 'var(--marigold)' }} aria-label="TV volume" />
        </div>
      </div>

      <details className="section">
        <summary style={{ fontWeight: 800 }}>Jump to…</summary>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
          <button className="btn btn-dark btn-sm" onClick={() => act('lobby')}>Lobby</button>
          {[1, 2, 3, 4, 5, 6].map((x) => <button key={x} className="btn btn-dark btn-sm" onClick={() => act('goto', { round: x })}>Round {ROMAN[x]} ({view.roundSizes[x - 1]})</button>)}
          {view.partnerCall !== 'unused' && <button className="btn btn-dark btn-sm" onClick={() => act('resetCallLifeline')}>Give {CALL_WHO} back</button>}
        </div>
      </details>
    </div>
  );
}

function useCountdown(view: View) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (view.autoNextIn === null || view.autoNextIn === undefined) { setLeft(null); return; }
    const end = Date.now() + view.autoNextIn;
    const tick = () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [view.v, view.autoNextIn]);
  return left;
}

function AutoBox({ view, act, busy }: { view: View; act: Act; busy: boolean }) {
  const left = useCountdown(view);
  return (
    <div className="section" style={{ gap: 8 }}>
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <span style={{ fontWeight: 800 }}>Auto pilot</span>
        <button className="btn btn-dark btn-sm" style={{ width: 'auto', padding: '0 14px', background: view.auto ? 'var(--green)' : undefined }} disabled={busy} onClick={() => act('auto')}>{view.auto ? 'On' : 'Off'}</button>
      </div>
      <span className="muted" style={{ fontSize: 13 }}>{view.auto ? 'Reveals as soon as everyone awake has answered (not the Feud), then moves on 7 seconds after the reveal.' : 'You press every button yourself.'}</span>
      {left !== null && view.stage === 'reveal' && (
        <button className="btn btn-sm" style={{ background: 'var(--marigold)', color: 'var(--night)' }} disabled={busy} onClick={() => act('autoHold')}>Next in {left}s · Hold here</button>
      )}
    </div>
  );
}

/** Add, rename or remove players mid-party. Host or admin password only. */
function PlayersBox({ view, act }: { view: View; act: Act }) {
  const [add, setAdd] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [to, setTo] = useState('');
  const [removing, setRemoving] = useState<string | null>(null);
  const friends = view.players.filter((p) => p.name !== GROOM);
  return (
    <div className="section" style={{ gap: 8 }}>
      <span style={{ fontWeight: 800 }}>👥 Players ({friends.length})</span>
      <span className="muted" style={{ fontSize: 13 }}>Add late arrivals, fix a name, or take someone out. Faded = not joined yet. Removed players keep their points if you add them back with the same name.</span>
      {friends.map((p) => {
        const fixed = p.name === PARTY.host;
        if (editing === p.name)
          return (
            <form key={p.name} className="row" style={{ flexWrap: 'nowrap', gap: 6 }} onSubmit={async (e) => { e.preventDefault(); if (await act('rosterRename', { from: p.name, to })) setEditing(null); }}>
              <input className="field" style={{ height: 44, fontSize: 16, flex: 1 }} maxLength={16} autoFocus value={to} onChange={(e) => setTo(e.target.value)} aria-label={`New name for ${p.name}`} />
              <button className="btn btn-coral btn-sm" style={{ width: 'auto', padding: '0 14px' }} disabled={!to.trim()}>Save</button>
              <button type="button" className="btn btn-dark btn-sm" style={{ width: 'auto', padding: '0 12px' }} onClick={() => setEditing(null)}>Cancel</button>
            </form>
          );
        if (removing === p.name)
          return (
            <div key={p.name} className="row" style={{ flexWrap: 'wrap', gap: 6, padding: '6px 8px', borderRadius: 10, background: 'rgba(255,94,58,0.12)' }}>
              <span style={{ flexBasis: '100%', fontSize: 14 }}>Remove {p.name}? Their points are kept if you add them back.</span>
              <span className="row" style={{ flexWrap: 'nowrap', gap: 6, marginLeft: 'auto' }}>
                <button className="btn btn-dark btn-sm" style={{ width: 'auto', padding: '0 12px' }} onClick={() => setRemoving(null)}>Keep</button>
                <button className="btn btn-red btn-sm" style={{ width: 'auto', padding: '0 14px' }} onClick={async () => { if (await act('rosterRemove', { name: p.name })) setRemoving(null); }}>Remove {p.name}</button>
              </span>
            </div>
          );
        return (
          <div key={p.name} className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap', gap: 6 }}>
            <span title={p.joined ? undefined : 'Not joined yet'} style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', opacity: p.joined ? 1 : 0.55 }}>
              <Avatar view={view} name={p.name} size={28} /> {p.name}
            </span>
            {fixed ? (
              <span className="muted" style={{ fontSize: 12 }}>host · fixed</span>
            ) : (
              <span className="row" style={{ flexWrap: 'nowrap', gap: 6 }}>
                <button className="btn btn-dark btn-sm" style={{ width: 'auto', padding: '0 12px' }} onClick={() => { setEditing(p.name); setTo(p.name); setRemoving(null); }}>Rename</button>
                <button className="btn btn-dark btn-sm" style={{ width: 'auto', padding: '0 12px' }} onClick={() => { setRemoving(p.name); setEditing(null); }} aria-label={`Remove ${p.name}`}>Remove</button>
              </span>
            )}
          </div>
        );
      })}
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap', gap: 6 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}><Avatar view={view} name={GROOM} size={28} /> {GROOM}</span>
        <span className="muted" style={{ fontSize: 12 }}>groom · fixed</span>
      </div>
      <form className="row" style={{ flexWrap: 'nowrap', gap: 6, marginTop: 4 }} onSubmit={async (e) => { e.preventDefault(); if (await act('rosterAdd', { name: add })) setAdd(''); }}>
        <input className="field" style={{ height: 44, fontSize: 16, flex: 1 }} maxLength={16} placeholder="Add a player" value={add} onChange={(e) => setAdd(e.target.value)} aria-label="New player name" />
        <button className="btn btn-coral btn-sm" style={{ width: 'auto', padding: '0 16px' }} disabled={!add.trim()}>Add</button>
      </form>
    </div>
  );
}

export function ScoresPanel({ view, act, canReset }: { view: View; act: Act; canReset: boolean }) {
  const [reset, setReset] = useState('');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {canReset && <PlayersBox view={view} act={act} />}
      <div className="section" style={{ gap: 8 }}>
        <span style={{ fontWeight: 800 }}>💤 Asleep / not playing</span>
        <span className="muted" style={{ fontSize: 13 }}>Switched-off people don’t hold up the auto reveal and skip clue/den turns. Their points stay.</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {view.players.filter((p) => p.joined).map((p) => (
            <button key={p.name} type="button" className="btn btn-dark btn-sm" style={{ width: 'auto', padding: '0 12px 0 4px', display: 'flex', alignItems: 'center', gap: 8, opacity: p.away ? 0.55 : 1, boxShadow: p.away ? 'inset 0 0 0 2px var(--salmon)' : undefined }} onClick={() => act('away', { name: p.name, on: !p.away })}>
              <Avatar view={view} name={p.name} size={28} /> {p.name} {p.away ? '💤' : ''}
            </button>
          ))}
        </div>
      </div>
      <div className="section" style={{ gap: 6 }}>
        {view.scores.rows.map((row, i) => (
          <div key={row.name} className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap', padding: '6px 0', borderTop: i ? '1px solid rgba(255,243,220,0.08)' : undefined }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 800 }}>
              <span className="display" style={{ width: 20, color: 'var(--marigold)' }}>{i + 1}</span>
              <Avatar view={view} name={row.name} size={34} /> {row.name}
              <span className="display" style={{ fontSize: 20 }}>{row.total}</span>
              {row.adj !== 0 && <span className="muted" style={{ fontSize: 12 }}>({row.adj > 0 ? '+' : ''}{row.adj})</span>}
            </span>
            <span className="row" style={{ flexWrap: 'nowrap' }}>
              <button className="btn btn-dark btn-sm" style={{ width: 50 }} onClick={() => act('adjust', { name: row.name, delta: -1 })} aria-label={`Take a point from ${row.name}`}>−1</button>
              <button className="btn btn-dark btn-sm" style={{ width: 50 }} onClick={() => act('adjust', { name: row.name, delta: 1 })} aria-label={`Give ${row.name} a point`}>+1</button>
            </span>
          </div>
        ))}
      </div>
      {canReset && (
        <details className="section">
          <summary style={{ fontWeight: 800, color: 'var(--salmon)' }}>Reset the game</summary>
          <p className="muted" style={{ fontSize: 14 }}>Wipes players, answers and scores. Keeps every question and photo. Use it after the test run.</p>
          <input className="field" style={{ height: 48, fontSize: 16 }} placeholder="Type RESET" value={reset} onChange={(e) => setReset(e.target.value)} />
          <button className="btn btn-red btn-sm" disabled={reset !== 'RESET'} onClick={async () => { if (await act('reset', { confirm: reset })) setReset(''); }}>Reset</button>
        </details>
      )}
    </div>
  );
}
