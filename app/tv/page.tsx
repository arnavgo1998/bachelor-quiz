'use client';
import { useEffect, useRef, useState } from 'react';
import { useGame } from '@/lib/client';
import { isUnlocked, play, setMasterVolume, startLoop, stopLoop, unlockAudio } from '@/lib/sfx';
import type { View } from '@/lib/view';
import { DrinkCallout, Intro, Leaderboard, Lobby, PhoneCall } from '@/components/tv/common';
import { TvClosest, TvDen, TvFeud, TvKbc, TvMeld, TvWhens } from '@/components/tv/rounds';
import { markLive, Wipe } from '@/components/tv/fx';
import { TestBadge, useBotHeartbeat } from '@/test-mode/client'; // TEST-MODE

const sceneOf = (v: View) =>
  v.stage === 'question' || v.stage === 'reveal' ? `q${v.round}:${v.q}` : v.stage === 'intro' || v.stage === 'scores' ? `${v.stage}${v.round}` : v.stage;

/** How long the DRINK call waits so it lands after each round's reveal choreography. */
function drinkLead(v: View) {
  if (v.round === 1) return v.stage === 'reveal' ? 500 + (v.r1?.tiles.filter((t) => !t.by).length ?? 0) * 650 + 900 : 1400;
  if (v.round === 2) return 1700 + (v.r2?.guesses?.length ?? 0) * 650 + 300 + 2500 + 1400;
  if (v.round === 3) return 3800;
  if (v.round === 5) return 5200;
  if (v.round === 6) return 3600;
  return 3700;
}

function Scene({ view }: { view: View }) {
  const live = view.stage === 'question' || view.stage === 'reveal';
  if (view.stage === 'lobby') return <Lobby view={view} />;
  if (view.stage === 'intro') return <Intro view={view} />;
  if (view.stage === 'scores' || view.stage === 'final') return <Leaderboard view={view} />;
  if (live && view.round === 1 && view.r1) return <TvFeud view={view} />;
  if (live && view.round === 2 && view.r2) return <TvClosest view={view} />;
  if (live && view.round === 3 && view.r3) return <TvKbc view={view} />;
  if (live && view.round === 4 && view.r4) return <TvWhens view={view} />;
  if (live && view.round === 5 && view.r5) return <TvMeld view={view} />;
  if (live && view.round === 6 && view.r6) return <TvDen view={view} />;
  return null;
}

/** Small "next in 7s" chip while auto pilot is counting down after a reveal. */
function AutoChip({ view }: { view: View }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (view.stage !== 'reveal' || view.autoNextIn === null || view.autoNextIn === undefined) { setLeft(null); return; }
    const end = Date.now() + view.autoNextIn;
    const tick = () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [view.v, view.stage, view.autoNextIn]);
  if (left === null || left > 10) return null;
  return <span className="mono" style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: 10, zIndex: 30, padding: '4px 14px', borderRadius: 999, background: 'rgba(8,17,31,0.75)', color: 'var(--cream)', fontSize: 15 }}>next in {left}s</span>;
}

/** Passive TV screen. No controls. Designed at 1280×720 and scaled to whatever it's cast to. */
export default function Tv() {
  const { view, offline } = useGame('tv');
  const [scale, setScale] = useState(1);
  const [shown, setShown] = useState<View | null>(null);
  const [wiping, setWiping] = useState(0);
  const [sound, setSound] = useState(false);
  const joined = useRef<number | null>(null);

  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / 1280, window.innerHeight / 720));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  // Scene changes get a stripe wipe; the new scene swaps in while the screen is covered.
  useEffect(() => {
    if (!view) return;
    if (view.stage === 'question') markLive(`r${view.round}:${view.q}`);
    if (!shown || sceneOf(shown) === sceneOf(view)) { setShown(view); return; }
    setWiping((w) => w + 1);
    play('whoosh');
    const t = setTimeout(() => setShown(view), 420);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  // Background beds + joins + volume.
  useEffect(() => {
    if (!view || !sound) return;
    setMasterVolume(view.volume);
    if (view.partnerCall === 'calling') { stopLoop('lobby'); stopLoop('suspense'); startLoop('ringing'); return; }
    stopLoop('ringing');
    if (view.stage === 'lobby') startLoop('lobby'); else stopLoop('lobby');
    if (view.round === 3 && view.stage === 'question') startLoop('suspense'); else stopLoop('suspense');
  }, [view, sound]);
  useEffect(() => {
    if (!view) return;
    const n = view.players.filter((p) => p.joined).length;
    if (joined.current !== null && n > joined.current) play('join');
    joined.current = n;
  }, [view]);

  useBotHeartbeat(!!view?.testMode); // TEST-MODE

  const enable = async () => { await unlockAudio(); setSound(isUnlocked()); };

  return (
    <div className="tv-wrap" onClick={!sound ? enable : undefined}>
      <div className="tv" style={{ transform: `scale(${scale})` }}>
        {shown && <Scene view={shown} />}
        {shown && shown.overlay === 'scores' && shown.stage !== 'scores' && shown.stage !== 'final' && (
          <div style={{ position: 'absolute', inset: 0, zIndex: 25 }}><Leaderboard view={shown} /></div>
        )}
        {shown && <DrinkCallout view={shown} lead={drinkLead(shown)} />}
        {shown && <PhoneCall view={shown} />}
        {view && <AutoChip view={view} />}
        {wiping > 0 && <Wipe key={wiping} />}
        {!sound && (
          <button type="button" onClick={enable} style={{ position: 'absolute', right: 20, bottom: 18, zIndex: 50, border: 0, borderRadius: 999, padding: '10px 18px', background: 'var(--cream)', color: 'var(--night)', fontWeight: 800, fontSize: 16, boxShadow: '0 6px 20px rgba(0,0,0,0.4)' }}>
            Click anywhere to turn the sound on
          </button>
        )}
        {shown && <TestBadge view={shown} />} {/* TEST-MODE */}
        {offline && <div className="mono" style={{ position: 'absolute', left: 16, bottom: 12, fontSize: 13, color: 'var(--salmon)', zIndex: 40 }}>reconnecting…</div>}
      </div>
    </div>
  );
}
