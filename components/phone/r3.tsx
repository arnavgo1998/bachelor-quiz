'use client';
import { CALL_WHO, ROUND3 } from '@/party.config';
import { LETTERS, Letter } from '@/lib/types';
import { MicIcon } from '../ui';
import { buzz } from '@/lib/selfie';
import { PhoneProps, PhoneTop, useConfirm } from './common';

export function R3Phone({ view, act, busy }: PhoneProps) {
  const r3 = view.r3!;
  const me = r3.me;
  const confirm = useConfirm();
  const n = r3.ladder.length;

  if (!me?.playing) {
    return (
      <>
        <PhoneTop view={view} />
        <div className="center-stack">
          <MicIcon size={64} color="var(--gold)" />
          <h1 className="display" style={{ fontSize: 36 }}>You&apos;re the quizmaster</h1>
          <p className="muted" style={{ fontSize: 17 }}>Run it from the host controls. Make {CALL_WHO} proud.</p>
        </div>
      </>
    );
  }

  const climbing = me.status === 'climbing';
  const audience = me.status === 'out' || me.status === 'walked' || me.status === 'won';
  const nextPts = r3.ladder[me.level] ?? r3.ladder[n - 1];
  const safeNow = Math.max(0, ...r3.safe.filter((l) => l <= me.level));

  const optionClass = (l: Letter, i: number) => {
    if (!r3.options[i]) return 'opt gone';
    if (r3.revealed && r3.correct === l) return 'opt right';
    if (r3.revealed && me.answer === l && l !== r3.correct) return 'opt wrong';
    return 'opt';
  };

  return (
    <div className="kbc" style={{ margin: -18, padding: 18, minHeight: '100dvh', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <PhoneTop view={view} label={`III · ${ROUND3} · Q${view.q + 1}`} />
      <span style={{ fontSize: 12, fontWeight: 800, letterSpacing: 0.5, color: 'var(--gold)', marginBottom: -8 }}>YOUR LADDER · LEVEL {me.level} OF {n}{r3.safe.length ? ` · SAFE AT ${r3.safe.join(' & ')}` : ''}</span>
      <div style={{ display: 'flex', gap: 5 }} aria-label={`Level ${me.level} of ${n}`}>
        {r3.ladder.map((_, i) => (
          <span key={i} style={{ flex: '1 1 0', height: 8, borderRadius: 4, background: i < me.level ? 'var(--gold)' : i === me.level && climbing ? 'var(--cream)' : 'var(--kbc-3)', boxShadow: r3.safe.includes(i + 1) ? '0 0 0 2px var(--lav)' : undefined }} />
        ))}
      </div>
      <span style={{ fontSize: 14, color: 'var(--lav)', marginTop: -6 }}>
        {climbing ? `On ${me.banked} · playing for ${nextPts} · miss and you drop to ${safeNow ? r3.ladder[safeNow - 1] : 0}, but keep playing` : me.status === 'won' ? `You climbed the whole ladder. ${me.banked} points!` : `Off the ladder with ${me.banked} points.`}
      </span>

      <h1 style={{ fontSize: 23, fontWeight: 800, lineHeight: 1.2 }}>{r3.question}</h1>

      {audience && !r3.revealed && <div style={{ fontWeight: 800, color: 'var(--gold)' }}>You&apos;re the audience now. What&apos;s the answer?</div>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {LETTERS.map((l, i) => {
          const pressed = audience ? me.vote === l : me.answer === l;
          return (
            <button
              key={l}
              type="button"
              className={optionClass(l, i)}
              aria-pressed={!r3.revealed && pressed}
              disabled={busy || r3.revealed || !r3.options[i] || (!climbing && !audience)}
              onClick={async () => { if (await act(audience ? 'r3Vote' : 'r3Answer', { choice: l })) buzz(); }}
            >
              <span className="l">{l}</span>
              <span style={{ flexGrow: 1 }}>{r3.options[i]}</span>
              {me.pollResult && r3.options[i] && <span className="mono" style={{ fontSize: 14, color: 'var(--gold)' }}>{me.pollResult[l]}</span>}
            </button>
          );
        })}
      </div>

      {me.pollResult && Object.values(me.pollResult).every((v) => v === 0) && (
        <span style={{ fontSize: 13, color: 'var(--lav)' }}>No votes yet. Shows what the other players have locked in, live.</span>
      )}

      {climbing && !r3.revealed && (
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="life" type="button" disabled={busy || me.fifty !== 'available'} onClick={() => act('r3Fifty')}>
            <span className="mono" style={{ fontSize: 18 }}>50:50</span>
            <span>{me.fifty === 'available' ? 'yours' : 'used'}</span>
          </button>
          <button className="life" type="button" disabled={busy || me.poll !== 'available'} onClick={() => act('r3Poll')}>
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 20V12M12 20V5M18 20v-6" /></svg>
            <span>{me.poll === 'available' ? 'Audience' : 'used'}</span>
          </button>
          <button
            className="life"
            type="button"
            disabled={busy}
            style={{ boxShadow: 'inset 0 0 0 2px var(--lav)', color: confirm.armed === 'walk' ? 'var(--kbc-2)' : 'var(--lav)', background: confirm.armed === 'walk' ? 'var(--lav)' : 'transparent' }}
            onClick={() => confirm.tap('walk', () => act('r3Walk'))}
          >
            <span style={{ fontSize: 16 }}>{confirm.armed === 'walk' ? 'Sure?' : 'Walk'}</span>
            <span>bank {me.banked}</span>
          </button>
        </div>
      )}

      <div style={{ marginTop: 'auto', textAlign: 'center', fontSize: 15, color: 'var(--lav)', minHeight: 22 }}>
        {r3.revealed
          ? me.answer === null
            ? ''
            : me.answer === r3.correct
              ? 'Correct!'
              : `Wrong. The answer was ${r3.correct}.`
          : climbing
            ? me.answer
              ? `Locked on ${me.answer}. You can change it until the reveal.`
              : 'Tap an answer to lock it in.'
            : ''}
      </div>
    </div>
  );
}
