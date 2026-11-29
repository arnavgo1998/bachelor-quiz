'use client';
import { useEffect, useRef, useState } from 'react';

/**
 * Motion primitives for the TV. Reveals are choreographed client-side:
 * a sequence only plays if this screen saw the question live; a TV that
 * (re)loads mid-reveal jumps straight to the end state instead of replaying.
 */
const seenLive = new Set<string>();
export const markLive = (key: string) => seenLive.add(key);

/** Steps through `delays` (ms from start) and returns the current step index (0..delays.length). */
export function useSequence(key: string, delays: number[], active = true) {
  const play = seenLive.has(key);
  const [step, setStep] = useState(play ? 0 : delays.length);
  useEffect(() => {
    if (!active) return;
    if (!seenLive.has(key)) { setStep(delays.length); return; }
    setStep(0);
    const ts = delays.map((d, i) => setTimeout(() => setStep(i + 1), d));
    return () => ts.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, active]);
  return step;
}

/** Number that rolls from `from` to `to`. */
export function CountUp({ to, from = 0, ms = 1100, format = (n: number) => String(n) }: { to: number; from?: number; ms?: number; format?: (n: number) => string }) {
  const [v, setV] = useState(from);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      const raw = from + (to - from) * e;
      setV(Number.isInteger(to) && Number.isInteger(from) ? Math.round(raw) : Math.round(raw * 100) / 100);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, from, ms]);
  return <>{format(v)}</>;
}

/** Types text out letter by letter. */
export function Typewriter({ text, speed = 38 }: { text: string; speed?: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    const t = setInterval(() => setN((x) => (x >= text.length ? (clearInterval(t), x) : x + 1)), speed);
    return () => clearInterval(t);
  }, [text, speed]);
  return <>{text.slice(0, n)}<span style={{ opacity: n < text.length ? 1 : 0 }}>▍</span></>;
}

/** Canvas-free confetti: 80 CSS pieces with randomised paths. */
export function Confetti({ count = 80 }: { count?: number }) {
  const pieces = useRef(
    Array.from({ length: count }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 0.8,
      dur: 2.4 + Math.random() * 1.8,
      rot: Math.random() * 720 - 360,
      drift: Math.random() * 160 - 80,
      color: ['#FFB627', '#FF5E3A', '#FFF3DC', '#19A974', '#2456B5', '#F4C542'][i % 6],
      w: 8 + Math.random() * 8,
      h: 12 + Math.random() * 12,
    })),
  ).current;
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden', zIndex: 15 }}>
      {pieces.map((p, i) => (
        <span
          key={i}
          style={{
            position: 'absolute', top: -30, left: `${p.left}%`, width: p.w, height: p.h, background: p.color, borderRadius: 2,
            animation: `confetti ${p.dur}s cubic-bezier(.2,.6,.4,1) ${p.delay}s both`,
            ['--rot' as string]: `${p.rot}deg`, ['--drift' as string]: `${p.drift}px`,
          }}
        />
      ))}
    </div>
  );
}

/** Giant strike X that slams in and fades. Keyed by the parent so each strike replays. */
export function BigX() {
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', animation: 'xfade 1.3s ease both' }}>
      <svg width="360" height="360" viewBox="0 0 100 100" style={{ animation: 'xslam 0.32s cubic-bezier(.2,1.4,.4,1) both', filter: 'drop-shadow(0 12px 0 #5a0f08)' }}>
        <rect x="6" y="6" width="88" height="88" rx="16" fill="#C2261A" stroke="#fff" strokeWidth="4" />
        <path d="M30 30 L70 70 M70 30 L30 70" stroke="#fff" strokeWidth="12" strokeLinecap="round" />
      </svg>
    </div>
  );
}

/** Diagonal stripe wipe between scenes. */
export function Wipe() {
  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: 35, pointerEvents: 'none', overflow: 'hidden' }}>
      {['#FF5E3A', '#FFB627', '#FFF3DC', '#0B1830'].map((c, i) => (
        <span key={c} style={{ position: 'absolute', top: -200, bottom: -200, width: 2200, left: -2400, background: c, transform: 'skewX(-18deg)', animation: `wipe 0.95s cubic-bezier(.7,0,.3,1) ${i * 0.07}s both` }} />
      ))}
    </div>
  );
}
