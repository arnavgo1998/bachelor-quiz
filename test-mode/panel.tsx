'use client';
import { CALL_WHO, PARTY } from '@/party.config';
import { useState } from 'react';
import { GROOM } from '@/lib/types';
import type { View } from '@/lib/view';
import { Avatar } from '@/components/ui';

type Act = (type: string, payload?: Record<string, unknown>) => Promise<boolean>;
const TESTERS = [PARTY.host, PARTY.setters[3], PARTY.setters[4]].filter(Boolean) as string[];

/** Rehearsal controls: pick who's human, bots play everyone else. */
export function TestPanel({ view, act, busy }: { view: View; act: Act; busy: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const everyone = view.players.map((p) => p.name);
  const bots = new Set(view.bots);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="section" style={{ gap: 10, boxShadow: view.testMode ? 'inset 0 0 0 2px var(--mint)' : undefined }}>
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <span>
            <span style={{ display: 'block', fontWeight: 800, fontSize: 19 }}>Test mode</span>
            <span className="muted" style={{ fontSize: 14 }}>Bots play for anyone marked Bot, so three of you can rehearse the whole night.</span>
          </span>
          <button className={`btn btn-sm ${view.testMode ? 'btn-dark' : 'btn-gold'}`} style={{ width: 'auto', flexShrink: 0 }} disabled={busy} onClick={() => act('testMode', { on: !view.testMode })}>
            {view.testMode ? 'Pause bots' : 'Start test'}
          </button>
        </div>
      </div>

      {view.testMode && (
        <>
          <div className="section" style={{ gap: 8 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span style={{ fontWeight: 800 }}>Who&apos;s a bot?</span>
              <button className="btn btn-dark btn-sm" style={{ width: 'auto', height: 36, fontSize: 13 }} onClick={async () => { for (const n of everyone) await act('setBot', { name: n, on: !TESTERS.includes(n) }); }}>
                Bots for everyone but the crew
              </button>
            </div>
            {everyone.map((n) => {
              const on = bots.has(n);
              return (
                <div key={n} className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap', padding: '4px 0' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 700 }}>
                    <Avatar view={view} name={n} size={34} /> {n}{n === GROOM ? ' (groom)' : ''}
                  </span>
                  <div className="segmented" style={{ width: 170 }}>
                    <button type="button" aria-pressed={!on} onClick={() => on && act('setBot', { name: n, on: false })}>Human</button>
                    <button type="button" aria-pressed={on} onClick={() => !on && act('setBot', { name: n, on: true })}>Bot</button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="section" style={{ gap: 6, fontSize: 15, lineHeight: 1.45 }}>
            <span style={{ fontWeight: 800 }}>How to rehearse</span>
            <span>1. Open the TV page on a laptop. While it&apos;s open, the bots play.</span>
            <span>2. Each of you plays on your own phone as yourself.</span>
            <span>3. Want to try the groom screens? Set {GROOM} to Human and join as him on a spare phone or browser with the groom PIN.</span>
            <span>4. Drive it from the Show tab. Try drinking mode, Call {CALL_WHO}, clues, undo and score fixes.</span>
          </div>
          <div className="section" style={{ gap: 8 }}>
            <span style={{ fontWeight: 800, color: 'var(--salmon)' }}>Done testing?</span>
            <span className="muted" style={{ fontSize: 14 }}>Wipes the test answers, scores and bot players, and turns test mode off. Every question and photo stays.</span>
            {confirm ? (
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <button className="btn btn-red btn-sm" disabled={busy} onClick={async () => { if (await act('endTest')) setConfirm(false); }}>Yes, end test & reset</button>
                <button className="btn btn-dark btn-sm" onClick={() => setConfirm(false)}>Cancel</button>
              </div>
            ) : (
              <button className="btn btn-red btn-sm" onClick={() => setConfirm(true)}>End test & reset</button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
