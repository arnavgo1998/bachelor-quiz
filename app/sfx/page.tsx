'use client';
import { useEffect, useState } from 'react';
import {
  type Loop,
  type Sfx,
  isUnlocked,
  play,
  renderInto,
  setMasterVolume,
  startLoop,
  stopLoop,
  unlockAudio,
} from '@/lib/sfx';

const SFX: { name: Sfx; note: string }[] = [
  { name: 'join', note: 'player joins lobby' },
  { name: 'sting', note: 'round intro slam' },
  { name: 'tick', note: 'someone locked in' },
  { name: 'lock', note: 'lock-in thunk' },
  { name: 'flip', note: 'feud tile flips' },
  { name: 'strike', note: 'wrong-answer buzzer' },
  { name: 'whoosh', note: 'transition' },
  { name: 'drumroll', note: 'build, no hit' },
  { name: 'reveal', note: 'big reveal hit' },
  { name: 'correct', note: 'happy chime' },
  { name: 'wrong', note: 'sad trombone' },
  { name: 'bust', note: 'bwomp + stamp' },
  { name: 'countup', note: 'points counting' },
  { name: 'heartbeat', note: 'double thump' },
  { name: 'ring', note: 'old telephone' },
  { name: 'jingle', note: 'who is it?!' },
  { name: 'drink', note: 'drink alarm' },
  { name: 'fanfare', note: 'winner fanfare' },
];

const LOOPS: { name: Loop; note: string }[] = [
  { name: 'lobby', note: 'chill groove' },
  { name: 'suspense', note: 'KBC tension bed' },
  { name: 'ringing', note: 'phone ringing' },
];

interface Measure {
  name: Sfx;
  declared: number;
  peak: number;
  rmsDb: number;
  loudestDb: number;
  audible40: number;
  audible60: number;
}

/** Offline render + measurement of every sound. Exposed on window for automated checks. */
async function renderAll(): Promise<Measure[]> {
  const sr = 48000;
  const out: Measure[] = [];
  for (const { name } of SFX) {
    const ctx = new OfflineAudioContext(2, sr * 5, sr);
    const t0 = 0.05;
    const declared = renderInto(ctx, ctx.destination, name, t0);
    const buf = await ctx.startRendering();
    const L = buf.getChannelData(0);
    const R = buf.getChannelData(1);
    let peak = 0;
    let first = -1;
    let last = -1;
    for (let i = 0; i < L.length; i++) {
      const a = Math.max(Math.abs(L[i]), Math.abs(R[i]));
      if (a > peak) peak = a;
      if (a > 0.001) {
        if (first < 0) first = i;
        last = i;
      }
    }
    let sum = 0;
    for (let i = Math.max(first, 0); i <= last; i++) sum += (L[i] * L[i] + R[i] * R[i]) / 2;
    const rms = Math.sqrt(sum / Math.max(1, last - first + 1));
    // 10 ms window RMS: last window above -40 dBFS, and the loudest 50 ms window
    const w = Math.floor(sr * 0.01);
    let lastLoud = 0;
    let loudest = 0;
    const win: number[] = [];
    for (let s = 0; s + w <= L.length; s += w) {
      let acc = 0;
      for (let i = s; i < s + w; i++) acc += (L[i] * L[i] + R[i] * R[i]) / 2;
      const r = Math.sqrt(acc / w);
      win.push(r);
      if (r > 0.01) lastLoud = s + w;
    }
    for (let i = 0; i + 5 <= win.length; i++) {
      const r = Math.sqrt(win.slice(i, i + 5).reduce((a, b) => a + b * b, 0) / 5);
      if (r > loudest) loudest = r;
    }
    const startSec = first / sr;
    out.push({
      name,
      declared: +declared.toFixed(2),
      peak: +peak.toFixed(3),
      rmsDb: +(20 * Math.log10(rms || 1e-9)).toFixed(1),
      loudestDb: +(20 * Math.log10(loudest || 1e-9)).toFixed(1),
      audible40: +(lastLoud / sr - startSec).toFixed(2),
      audible60: +((last - first) / sr).toFixed(2),
    });
  }
  return out;
}

const C = { bg: '#0B1830', cream: '#FFF3DC', dim: 'rgba(255,243,220,0.55)', line: 'rgba(255,243,220,0.18)' };

const btn: React.CSSProperties = {
  background: 'rgba(255,243,220,0.06)',
  color: C.cream,
  border: `1px solid ${C.line}`,
  borderRadius: 10,
  padding: '14px 12px',
  textAlign: 'left',
  cursor: 'pointer',
  font: 'inherit',
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
};

export default function SfxPage() {
  const [vol, setVol] = useState(1);
  const [ready, setReady] = useState(false);
  const [looping, setLooping] = useState<Record<Loop, boolean>>({ lobby: false, suspense: false, ringing: false });
  const [last, setLast] = useState<string>('');

  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__renderAll = renderAll;
    w.__sfx = { play, startLoop, stopLoop, isUnlocked, unlockAudio, setMasterVolume, renderInto };
    return () => {
      stopLoop();
    };
  }, []);

  async function ensure() {
    if (!isUnlocked()) await unlockAudio();
    setReady(isUnlocked());
  }

  async function onSfx(name: Sfx) {
    await ensure();
    play(name);
    setLast(name);
  }

  async function onLoop(name: Loop) {
    await ensure();
    if (looping[name]) stopLoop(name);
    else startLoop(name);
    setLooping((s) => ({ ...s, [name]: !s[name] }));
  }

  return (
    <main
      style={{
        minHeight: '100vh',
        background: C.bg,
        color: C.cream,
        padding: '32px 16px 64px',
        fontFamily: 'var(--font-bricolage), system-ui, sans-serif',
      }}
    >
      <div style={{ maxWidth: 920, margin: '0 auto' }}>
        <h1 style={{ fontFamily: 'var(--font-shrikhand), serif', fontWeight: 400, fontSize: 40, margin: 0 }}>Sound check</h1>
        <p style={{ color: C.dim, margin: '6px 0 24px' }}>
          Every sound is synthesised in the browser, all in D major / B minor. {ready ? 'Audio is live.' : 'Tap anything to wake the audio.'}
        </p>

        <label style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 28 }}>
          <span style={{ fontFamily: 'var(--font-dmmono), monospace', fontSize: 13, letterSpacing: 1 }}>MASTER</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={vol}
            onChange={(e) => {
              const v = Number(e.target.value);
              setVol(v);
              setMasterVolume(v);
            }}
            onPointerDown={() => void ensure()}
            style={{ flex: 1, maxWidth: 360, accentColor: C.cream }}
          />
          <span style={{ fontFamily: 'var(--font-dmmono), monospace', fontSize: 13, width: 40 }}>{Math.round(vol * 100)}</span>
        </label>

        <h2 style={{ fontSize: 14, fontFamily: 'var(--font-dmmono), monospace', letterSpacing: 2, color: C.dim, fontWeight: 400 }}>
          ONE-SHOTS
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10, marginBottom: 32 }}>
          {SFX.map(({ name, note }) => (
            <button
              key={name}
              data-sfx={name}
              onClick={() => void onSfx(name)}
              style={{ ...btn, borderColor: last === name ? C.cream : C.line }}
            >
              <span style={{ fontSize: 18, fontWeight: 700 }}>{name}</span>
              <span style={{ fontSize: 12, color: C.dim }}>{note}</span>
            </button>
          ))}
        </div>

        <h2 style={{ fontSize: 14, fontFamily: 'var(--font-dmmono), monospace', letterSpacing: 2, color: C.dim, fontWeight: 400 }}>
          LOOPS
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10 }}>
          {LOOPS.map(({ name, note }) => (
            <button
              key={name}
              data-loop={name}
              onClick={() => void onLoop(name)}
              style={{
                ...btn,
                background: looping[name] ? C.cream : btn.background,
                color: looping[name] ? C.bg : C.cream,
              }}
            >
              <span style={{ fontSize: 18, fontWeight: 700 }}>
                {looping[name] ? '■ ' : '▶ '}
                {name}
              </span>
              <span style={{ fontSize: 12, opacity: 0.7 }}>{note}</span>
            </button>
          ))}
          <button
            data-loop="stop-all"
            onClick={() => {
              stopLoop();
              setLooping({ lobby: false, suspense: false, ringing: false });
            }}
            style={btn}
          >
            <span style={{ fontSize: 18, fontWeight: 700 }}>stop all</span>
            <span style={{ fontSize: 12, color: C.dim }}>fade out loops</span>
          </button>
        </div>
      </div>
    </main>
  );
}
