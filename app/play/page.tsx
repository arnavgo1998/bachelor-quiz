'use client';
import { useEffect, useRef } from 'react';
import { buzz } from '@/lib/selfie';
import { useRouter } from 'next/navigation';
import { useActions, useGame } from '@/lib/client';
import { GROOM } from '@/lib/types';
import { DrinkFlash, Toast } from '@/components/ui';
import { Intro, Lobby, PhoneProps, Scores, Waiting } from '@/components/phone/common';
import { R1Groom, R1Player } from '@/components/phone/r1';
import { R2Phone } from '@/components/phone/r2';
import { R3Phone } from '@/components/phone/r3';
import { R4Phone } from '@/components/phone/r4';
import { R5Phone } from '@/components/phone/r5';
import { R6Phone } from '@/components/phone/r6';

export default function Play() {
  const router = useRouter();
  const { view, offline, refresh } = useGame('play');
  const { act, toast, busy } = useActions(refresh);

  useEffect(() => {
    if (view && !view.me) router.replace('/');
  }, [view, router]);
  // A buzz when it becomes your turn, or when you have to drink.
  const myTurn = !!view && view.r1?.turn === view.me;
  const prevTurn = useRef(false);
  useEffect(() => { if (myTurn && !prevTurn.current) buzz([60, 60, 120]); prevTurn.current = myTurn; }, [myTurn]);
  const drinking = !!view && view.drinks.some((d) => d.name === view.me);
  useEffect(() => { if (drinking) buzz([200, 100, 200]); }, [drinking]);

  if (!view || !view.me) return <main className="phone"><div className="center-stack"><span className="display pulse" style={{ fontSize: 36 }}>Loading…</span></div></main>;

  const p: PhoneProps = { view, act, busy };
  const isGroom = view.me === GROOM;
  const groomScreen = isGroom && (view.round === 1 || view.round === 2) && (view.stage === 'question' || view.stage === 'reveal');

  let body: React.ReactNode;
  if (view.stage === 'lobby') body = <Lobby view={view} />;
  else if (view.stage === 'intro') body = <Intro view={view} />;
  else if (view.stage === 'scores' || view.stage === 'final') body = <Scores view={view} />;
  else if (view.round === 1 && view.r1) body = isGroom ? <R1Groom {...p} /> : <R1Player {...p} />;
  else if (view.round === 2 && view.r2) body = <R2Phone {...p} />;
  else if (view.round === 3 && view.r3) body = <R3Phone {...p} />;
  else if (view.round === 4 && view.r4) body = <R4Phone {...p} />;
  else if (view.round === 5 && view.r5) body = <R5Phone {...p} />;
  else if (view.round === 6 && view.r6) body = <R6Phone {...p} />;
  else body = <Waiting view={view} title="Hang tight…" sub="Watch the TV." />;

  return (
    <main className={`phone ${groomScreen ? 'groom' : ''}`} style={groomScreen ? { maxWidth: 'none' } : undefined}>
      <div key={`${view.stage}-${view.round}-${view.q}`} className="screen-in" style={{ maxWidth: groomScreen ? 444 : undefined, width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16, flexGrow: 1 }}>
        {body}
      </div>
      {view.crew && (
        <a href="/backstage" style={{ position: 'fixed', right: 14, bottom: 'max(14px, env(safe-area-inset-bottom))', zIndex: 40, display: 'flex', alignItems: 'center', gap: 8, height: 40, padding: '0 14px', borderRadius: 999, background: 'rgba(8,17,31,0.88)', color: 'var(--marigold)', fontSize: 14, fontWeight: 800, textDecoration: 'none', boxShadow: '0 0 0 1.5px rgba(255,182,39,0.5), 0 8px 24px rgba(0,0,0,0.4)', backdropFilter: 'blur(6px)' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h10M4 18h6" /></svg> Backstage
        </a>
      )}
      {offline && <div className="toast" style={{ top: 12, bottom: 'auto' }}>Reconnecting…</div>}
      <Toast msg={toast} />
      <DrinkFlash view={view} />
    </main>
  );
}
