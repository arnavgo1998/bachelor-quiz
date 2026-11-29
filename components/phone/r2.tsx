'use client';
import { useEffect, useState } from 'react';
import { fmt } from '@/lib/client';
import { GROOM } from '@/lib/types';
import { buzz } from '@/lib/selfie';
import { Keypad, PhoneProps, PhoneTop } from './common';

export function R2Phone({ view, act, busy }: PhoneProps) {
  const r2 = view.r2!;
  const isGroom = view.me === GROOM;
  const locked = isGroom ? r2.groomAnswer : r2.myGuess;
  const [val, setVal] = useState('');
  const [editing, setEditing] = useState(true);
  const draft = isGroom ? r2.groomDraft : null;
  useEffect(() => { setVal(locked !== null ? String(locked) : draft !== null ? String(draft) : ''); setEditing(locked === null); }, [view.q, locked, draft]);

  if (r2.revealed && r2.answer !== null) {
    const res = r2.result!;
    const mine = r2.myGuess;
    const won = res.winners.includes(view.me ?? '');
    const bust = res.busts.includes(view.me ?? '');
    return (
      <>
        <PhoneTop view={view} />
        <div className="center-stack">
          <span className="kicker">The real answer</span>
          <span className="display shadow-coral" style={{ fontSize: 58, lineHeight: 1, color: isGroom ? 'var(--night)' : 'var(--marigold)', textShadow: isGroom ? 'none' : undefined }}>{r2.prefix}{fmt(r2.answer)}{r2.unit ? ` ${r2.unit}` : ''}</span>
          {!isGroom && (
            <div className="card" style={{ width: '100%', fontSize: 20, fontWeight: 800, color: won ? 'var(--mint)' : bust ? 'var(--salmon)' : 'var(--cream)' }}>
              {mine === null ? 'You didn’t lock in.' : won ? `You win it! +${res.exact ? 5 : 3}` : bust ? `Bust. ${r2.prefix}${fmt(mine)} was over.` : `${r2.prefix}${fmt(mine)}: not close enough.`}
            </div>
          )}
          {isGroom && <p style={{ fontSize: 17 }}>{res.winners.length ? `${res.winners.join(' & ')} got closest.` : 'Nobody got under you.'}</p>}
        </div>
      </>
    );
  }

  return (
    <>
      <PhoneTop view={view} dark={isGroom} label={isGroom ? `Groom portal · Q${view.q + 1}/${view.total}` : undefined} />
      <h1 style={{ fontSize: 23, fontWeight: 800, lineHeight: 1.2 }}>{r2.question}</h1>
      {isGroom && <p style={{ fontSize: 15, marginTop: -6 }}>Type the real answer. Be honest, the boys will find out.</p>}
      {editing ? (
        <>
          <Keypad value={val} onChange={setVal} prefix={r2.prefix} unit={r2.unit} decimal={r2.decimal} max={r2.max} />
          <button
            className={isGroom ? 'btn' : 'btn btn-coral'}
            style={isGroom ? { background: 'var(--night)', color: 'var(--marigold)', boxShadow: '0 6px 0 #000', marginTop: 'auto' } : { marginTop: 'auto' }}
            disabled={busy || val === '' || val.endsWith('.')}
            onClick={async () => { if (await act(isGroom ? 'g2Lock' : 'r2Guess', { value: Number(val) })) { setEditing(false); buzz(); } }}
          >
            {isGroom ? 'Lock the real answer' : 'Lock it in'}
          </button>
        </>
      ) : (
        <div className="center-stack">
          <span className="stamp display" style={{ fontSize: 22, padding: '4px 14px', borderRadius: 8, background: isGroom ? 'var(--night)' : 'var(--marigold)', color: isGroom ? 'var(--marigold)' : 'var(--night)' }}>LOCKED IN</span>
          <span className="display" style={{ fontSize: 44 }}>{r2.prefix}{fmt(locked ?? 0)}</span>
          <p style={{ fontSize: 16, opacity: 0.8, maxWidth: 280 }}>
            {isGroom ? `${r2.locked.length} of 6 boys have guessed.` : 'One rupee over and you get nothing.'}
          </p>
          <button className={isGroom ? 'btn' : 'btn btn-ghost'} style={isGroom ? { background: 'transparent', boxShadow: 'inset 0 0 0 2px var(--night)', color: 'var(--night)' } : undefined} onClick={() => setEditing(true)}>
            Change it
          </button>
        </div>
      )}
    </>
  );
}
