'use client';

/**
 * the groom’s Last Quiz: the sound kit.
 *
 * Every sound is synthesised live with the Web Audio API. No samples, no files.
 * The whole kit lives in D major / B minor so stings, chimes, the fanfare and the
 * lobby groove all sit in the same harmonic world when they overlap.
 *
 * Each sound is a pure function `(ctx, out, t) => duration` so the exact same
 * code drives live playback and OfflineAudioContext renders (see `renderInto`).
 */

export type Sfx =
  | 'join'
  | 'sting'
  | 'tick'
  | 'lock'
  | 'flip'
  | 'strike'
  | 'whoosh'
  | 'drumroll'
  | 'reveal'
  | 'correct'
  | 'wrong'
  | 'bust'
  | 'countup'
  | 'heartbeat'
  | 'ring'
  | 'jingle'
  | 'drink'
  | 'fanfare';

export type Loop = 'lobby' | 'suspense' | 'ringing';

type Ctx = BaseAudioContext;
type Voice = (ctx: Ctx, out: AudioNode, t: number) => number;

/* ------------------------------------------------------------------ */
/* Pitch: one key for the whole kit (D major / B minor)               */
/* ------------------------------------------------------------------ */

const NOTES = {
  D1: 26, A1: 33, B1: 35,
  D2: 38, E2: 40, Fs2: 42, G2: 43, A2: 45, As2: 46, B2: 47, Cs3: 49,
  D3: 50, E3: 52, Fs3: 54, G3: 55, A3: 57, As3: 58, B3: 59, Cs4: 61,
  D4: 62, E4: 64, Fs4: 66, G4: 67, A4: 69, As4: 70, B4: 71, Cs5: 73,
  D5: 74, E5: 76, Fs5: 78, G5: 79, A5: 81, As5: 82, B5: 83, Cs6: 85,
  D6: 86, E6: 88, Fs6: 90, A6: 93, B6: 95, D7: 98,
} as const;
type Note = keyof typeof NOTES;

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const hz = (n: Note) => mtof(NOTES[n]);

/* ------------------------------------------------------------------ */
/* Deterministic randomness (renders are reproducible)                */
/* ------------------------------------------------------------------ */

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(0x5eed);

/* ------------------------------------------------------------------ */
/* Per-context shared resources                                       */
/* ------------------------------------------------------------------ */

const noiseCache = new WeakMap<Ctx, AudioBuffer>();
function getNoise(ctx: Ctx): AudioBuffer {
  let b = noiseCache.get(ctx);
  if (!b) {
    const len = Math.floor(ctx.sampleRate * 2);
    b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    const r = mulberry32(1234);
    for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
    noiseCache.set(ctx, b);
  }
  return b;
}

/** Small, soft room: ~0.9 s stereo decay, darkened, with a hint of early reflections. */
const irCache = new WeakMap<Ctx, AudioBuffer>();
function getImpulse(ctx: Ctx): AudioBuffer {
  let b = irCache.get(ctx);
  if (!b) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 0.7); // shorter tail = far less work for the reverb on slower laptops
    b = ctx.createBuffer(2, len, sr);
    const r = mulberry32(777);
    const pre = Math.floor(sr * 0.012);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let lp = 0;
      for (let i = pre; i < len; i++) {
        const tt = (i - pre) / sr;
        // one-pole lowpass that closes over time: the tail gets darker as it decays
        const k = 0.55 - 0.4 * Math.min(1, tt / 0.8);
        lp += k * (r() * 2 - 1 - lp);
        d[i] = lp * Math.exp(-tt * 6.5);
      }
      // a few discrete early reflections, different per side
      const taps = ch === 0 ? [0.019, 0.031, 0.047] : [0.023, 0.037, 0.053];
      taps.forEach((tp, j) => {
        const idx = Math.floor(sr * tp);
        if (idx < len) d[idx] += (0.5 - j * 0.12) * (ch === 0 ? 1 : -1);
      });
    }
    irCache.set(ctx, b);
  }
  return b;
}

/** Final safety stage: transparent below ~0.6, rounds off smoothly, can never exceed 0.95. */
function softClipCurve(): Float32Array<ArrayBuffer> {
  const n = 2048;
  const c = new Float32Array(new ArrayBuffer(n * 4));
  const knee = 0.6;
  const ceil = 0.95;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const ax = Math.abs(x);
    let y: number;
    if (ax <= knee) y = ax;
    else y = knee + (ceil - knee) * Math.tanh((ax - knee) / (ceil - knee));
    c[i] = Math.sign(x) * y;
  }
  return c;
}

interface Bus {
  input: GainNode;
  out: GainNode; // master volume lives here
}

/**
 * input ─┬─ dry ─────────────┬─ compressor ─ trim ─ soft clip ─ master ─▶ dest
 *        └─ convolver ─ wet ─┘
 */
const busCache = new WeakMap<Ctx, Map<AudioNode, Bus>>();
function getBus(ctx: Ctx, dest: AudioNode): Bus {
  let m = busCache.get(ctx);
  if (!m) {
    m = new Map();
    busCache.set(ctx, m);
  }
  let bus = m.get(dest);
  if (bus) return bus;

  const input = ctx.createGain();
  const verb = ctx.createConvolver();
  verb.buffer = getImpulse(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.16;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.knee.value = 10;
  comp.ratio.value = 3;
  comp.attack.value = 0.004;
  comp.release.value = 0.22;
  const trim = ctx.createGain();
  trim.gain.value = 0.8; // offsets the compressor's built-in makeup gain
  const clip = ctx.createWaveShaper();
  clip.curve = softClipCurve();
  const out = ctx.createGain();
  out.gain.value = 1;

  input.connect(comp);
  input.connect(verb);
  verb.connect(wet);
  wet.connect(comp);
  comp.connect(trim);
  trim.connect(clip);
  clip.connect(out);
  out.connect(dest);

  bus = { input, out };
  m.set(dest, bus);
  return bus;
}

/* ------------------------------------------------------------------ */
/* Envelope + node helpers                                            */
/* ------------------------------------------------------------------ */

const EPS = 0.0001;

/** Percussive envelope: 0 → peak (linear) → silence (exponential). Never jumps. */
function perc(p: AudioParam, t: number, peak: number, attack: number, decay: number): number {
  p.setValueAtTime(0, t);
  p.linearRampToValueAtTime(peak, t + attack);
  p.exponentialRampToValueAtTime(EPS, t + attack + decay);
  p.linearRampToValueAtTime(0, t + attack + decay + 0.015);
  return t + attack + decay + 0.015;
}

interface Adsr {
  a: number;
  d: number;
  s: number; // fraction of peak
  r: number;
}
/** ADSR with gate length `gate` (time from t until release begins). */
function adsr(p: AudioParam, t: number, peak: number, gate: number, e: Adsr): number {
  const sus = Math.max(peak * e.s, EPS);
  const g = Math.max(gate, 0.002);
  p.setValueAtTime(0, t);
  if (g <= e.a) {
    // released during the attack: stop rising where we are
    p.linearRampToValueAtTime(Math.max((peak * g) / e.a, EPS), t + g);
  } else {
    p.linearRampToValueAtTime(peak, t + e.a);
    if (g < e.a + e.d) {
      // released mid-decay: ramp to the exact value the decay would have reached
      p.exponentialRampToValueAtTime(Math.max(peak * Math.pow(sus / peak, (g - e.a) / e.d), EPS), t + g);
    } else {
      p.exponentialRampToValueAtTime(sus, t + e.a + e.d);
      p.setValueAtTime(sus, t + g);
    }
  }
  const rs = t + g;
  p.exponentialRampToValueAtTime(EPS, rs + e.r);
  p.linearRampToValueAtTime(0, rs + e.r + 0.015);
  return rs + e.r + 0.015;
}

function gainNode(ctx: Ctx, v = 0): GainNode {
  const g = ctx.createGain();
  g.gain.value = v;
  return g;
}

function filter(ctx: Ctx, type: BiquadFilterType, f: number, q = 0.707): BiquadFilterNode {
  const b = ctx.createBiquadFilter();
  b.type = type;
  b.frequency.value = f;
  b.Q.value = q;
  return b;
}

function osc(ctx: Ctx, type: OscillatorType, f: number, t: number, stop: number, detune = 0): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (detune) o.detune.setValueAtTime(detune, t);
  o.start(t);
  o.stop(stop + 0.05);
  return o;
}

function noise(ctx: Ctx, t: number, stop: number, rate = 1): AudioBufferSourceNode {
  const s = ctx.createBufferSource();
  s.buffer = getNoise(ctx);
  s.loop = true;
  s.playbackRate.value = rate;
  s.start(t, rnd() * 1.8);
  s.stop(stop + 0.05);
  return s;
}

function pan(ctx: Ctx, out: AudioNode, p: number): AudioNode {
  if (!p) return out;
  const sp = ctx.createStereoPanner();
  sp.pan.value = Math.max(-1, Math.min(1, p));
  sp.connect(out);
  return sp;
}

/** Connect nodes in series, return the first. */
function chain(...nodes: AudioNode[]): AudioNode {
  for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
  return nodes[0];
}

/* ------------------------------------------------------------------ */
/* Instruments                                                        */
/* ------------------------------------------------------------------ */

interface ToneOpts {
  f: number;
  t: number;
  gate: number;
  gain: number;
  type?: OscillatorType;
  env?: Adsr;
  glideFrom?: number;
  glideTime?: number;
  detune?: number;
  lp?: number;
  pan?: number;
}
function tone(ctx: Ctx, out: AudioNode, o: ToneOpts): number {
  const env = o.env ?? { a: 0.005, d: 0.08, s: 0.6, r: 0.12 };
  const end = o.t + Math.max(o.gate, env.a + env.d) + env.r + 0.02;
  const v = osc(ctx, o.type ?? 'sine', o.glideFrom ?? o.f, o.t, end, o.detune ?? 0);
  if (o.glideFrom) v.frequency.exponentialRampToValueAtTime(o.f, o.t + (o.glideTime ?? 0.05));
  const g = gainNode(ctx);
  adsr(g.gain, o.t, o.gain, o.gate, env);
  const dest = pan(ctx, out, o.pan ?? 0);
  if (o.lp) chain(v, filter(ctx, 'lowpass', o.lp), g, dest);
  else chain(v, g, dest);
  return end;
}

/** Glockenspiel / celesta style bar: inharmonic partials, highs die first, soft mallet tick. */
function bell(ctx: Ctx, out: AudioNode, f: number, t: number, gain: number, decay = 1.1, p = 0): number {
  const dest = pan(ctx, out, p);
  const partials: [number, number, number][] = [
    [1, 1, 1],
    [2, 0.22, 0.55],
    [2.76, 0.3, 0.4],
    [5.4, 0.12, 0.22],
    [8.93, 0.05, 0.12],
  ];
  for (const [ratio, amp, dk] of partials) {
    const pf = f * ratio;
    if (pf > 16000) continue;
    const o = osc(ctx, 'sine', pf, t, t + decay * dk + 0.05);
    const g = gainNode(ctx);
    perc(g.gain, t, gain * amp, 0.002, decay * dk);
    chain(o, g, dest);
  }
  // mallet tick
  const n = noise(ctx, t, t + 0.03);
  const ng = gainNode(ctx);
  perc(ng.gain, t, gain * 0.25, 0.001, 0.012);
  chain(n, filter(ctx, 'bandpass', Math.min(f * 4, 12000), 1.5), ng, dest);
  return t + decay;
}

/** Marimba-ish wooden bar: warm fundamental, 4th-harmonic knock, quick decay. */
function marimba(ctx: Ctx, out: AudioNode, f: number, t: number, gain: number, decay = 0.38, p = 0): number {
  const dest = pan(ctx, out, p);
  const layers: [number, number, number][] = [
    [1, 1, 1],
    [4, 0.28, 0.22],
    [9.8, 0.06, 0.08],
  ];
  for (const [ratio, amp, dk] of layers) {
    const o = osc(ctx, 'sine', f * ratio, t, t + decay * dk + 0.05);
    const g = gainNode(ctx);
    perc(g.gain, t, gain * amp, 0.003, decay * dk);
    chain(o, g, dest);
  }
  return t + decay;
}

/** Synth brass: detuned saws, filter that blooms then settles, a lip "scoop" into pitch, late vibrato. */
function brass(
  ctx: Ctx,
  out: AudioNode,
  f: number,
  t: number,
  gate: number,
  gain: number,
  o: { bright?: number; p?: number; release?: number } = {},
): number {
  const bright = o.bright ?? 1;
  const release = o.release ?? 0.18;
  const end = t + gate + release + 0.05;
  const dest = pan(ctx, out, o.p ?? 0);
  const lp = filter(ctx, 'lowpass', f * 1.5, 1.6);
  const top = Math.min(f * 7 * bright, 9000);
  lp.frequency.setValueAtTime(f * 1.2, t);
  lp.frequency.exponentialRampToValueAtTime(top, t + 0.045);
  lp.frequency.exponentialRampToValueAtTime(Math.min(f * 3.2 * bright, 6000), t + 0.32);
  const amp = gainNode(ctx);
  adsr(amp.gain, t, gain, gate, { a: 0.018, d: 0.22, s: 0.68, r: release });

  // vibrato fades in on held notes
  let vib: GainNode | null = null;
  if (gate > 0.45) {
    const lfo = osc(ctx, 'sine', 5.4, t, end);
    vib = gainNode(ctx);
    vib.gain.setValueAtTime(0, t);
    vib.gain.setValueAtTime(0, t + 0.3);
    vib.gain.linearRampToValueAtTime(7, t + 0.7);
    lfo.connect(vib);
  }
  for (const det of [-8, 0, 7]) {
    const v = osc(ctx, 'sawtooth', f, t, end);
    v.detune.setValueAtTime(det - 35, t);
    v.detune.linearRampToValueAtTime(det, t + 0.05);
    if (vib) vib.connect(v.detune);
    v.connect(lp);
  }
  chain(lp, amp, dest);
  return end;
}

/** Electric piano (FM): bell-ish bark on attack mellowing into a round tone. */
function epiano(ctx: Ctx, out: AudioNode, f: number, t: number, gate: number, gain: number, p = 0): number {
  const release = 0.35;
  const end = t + gate + release + 0.05;
  const dest = pan(ctx, out, p);
  const car = osc(ctx, 'sine', f, t, end);
  const mod = osc(ctx, 'sine', f, t, end);
  const idx = gainNode(ctx);
  idx.gain.setValueAtTime(0, t);
  idx.gain.linearRampToValueAtTime(f * 1.4, t + 0.004);
  idx.gain.exponentialRampToValueAtTime(f * 0.18, t + 0.5);
  chain(mod, idx);
  idx.connect(car.frequency);
  const amp = gainNode(ctx);
  adsr(amp.gain, t, gain, gate, { a: 0.006, d: 1.1, s: 0.3, r: release });
  chain(car, filter(ctx, 'lowpass', 2800), amp, dest);
  // tine: a faint high partial that dies fast
  const tine = osc(ctx, 'sine', f * 7.02, t, t + 0.2);
  const tg = gainNode(ctx);
  perc(tg.gain, t, gain * 0.05, 0.002, 0.12);
  chain(tine, tg, dest);
  return end;
}

/** Soft round kick. */
function kick(ctx: Ctx, out: AudioNode, t: number, gain: number, f0 = 140, f1 = 46, decay = 0.36): number {
  const o = osc(ctx, 'sine', f0, t, t + decay + 0.05);
  o.frequency.exponentialRampToValueAtTime(f1, t + 0.11);
  const g = gainNode(ctx);
  perc(g.gain, t, gain, 0.003, decay);
  chain(o, g, out);
  const n = noise(ctx, t, t + 0.02);
  const ng = gainNode(ctx);
  perc(ng.gain, t, gain * 0.12, 0.001, 0.008);
  chain(n, filter(ctx, 'highpass', 3000), ng, out);
  return t + decay;
}

function snare(ctx: Ctx, out: AudioNode, t: number, gain: number, decay = 0.11, p = 0): number {
  const dest = pan(ctx, out, p);
  const n = noise(ctx, t, t + decay + 0.05);
  const ng = gainNode(ctx);
  perc(ng.gain, t, gain, 0.001, decay);
  chain(n, filter(ctx, 'highpass', 1400), filter(ctx, 'peaking', 4200, 1), ng, dest);
  const body = osc(ctx, 'triangle', 205, t, t + 0.08);
  body.frequency.exponentialRampToValueAtTime(165, t + 0.05);
  const bg = gainNode(ctx);
  perc(bg.gain, t, gain * 0.55, 0.001, 0.055);
  chain(body, bg, dest);
  return t + decay;
}

function shaker(ctx: Ctx, out: AudioNode, t: number, gain: number, p = 0.25): number {
  const dest = pan(ctx, out, p);
  const n = noise(ctx, t, t + 0.09);
  const g = gainNode(ctx);
  perc(g.gain, t, gain, 0.012, 0.045);
  chain(n, filter(ctx, 'highpass', 5500), filter(ctx, 'bandpass', 8500, 0.9), g, dest);
  return t + 0.06;
}

/** Crash cymbal: metallic square cluster + bright noise, long shimmering decay. */
function crash(ctx: Ctx, out: AudioNode, t: number, gain: number, decay = 1.8): number {
  const end = t + decay + 0.05;
  const hp = filter(ctx, 'highpass', 5200, 0.5);
  const sheen = filter(ctx, 'peaking', 9000, 0.8);
  sheen.gain.value = 4;
  const g = gainNode(ctx);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.004);
  g.gain.exponentialRampToValueAtTime(gain * 0.35, t + 0.18);
  g.gain.exponentialRampToValueAtTime(EPS, t + decay);
  g.gain.linearRampToValueAtTime(0, t + decay + 0.02);
  chain(hp, sheen, g, pan(ctx, out, 0.15));
  for (const fr of [263, 400, 421, 539, 587, 845]) {
    const o = osc(ctx, 'square', fr * 1.7, t, end);
    const og = gainNode(ctx, 0.11);
    chain(o, og, hp);
  }
  const n = noise(ctx, t, end);
  const ng = gainNode(ctx, 0.7);
  chain(n, ng, hp);
  return t + decay;
}

/** Timpani-ish boom on a pitch. */
function boom(ctx: Ctx, out: AudioNode, f: number, t: number, gain: number, decay = 0.9): number {
  const o = osc(ctx, 'sine', f * 1.35, t, t + decay + 0.05);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
  const g = gainNode(ctx);
  perc(g.gain, t, gain, 0.004, decay);
  chain(o, g, out);
  const o2 = osc(ctx, 'sine', f * 1.5 * 1.35, t, t + decay * 0.5);
  o2.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.06);
  const g2 = gainNode(ctx);
  perc(g2.gain, t, gain * 0.3, 0.004, decay * 0.45);
  chain(o2, g2, out);
  const n = noise(ctx, t, t + 0.12);
  const ng = gainNode(ctx);
  perc(ng.gain, t, gain * 0.35, 0.002, 0.07);
  chain(n, filter(ctx, 'lowpass', 900), ng, out);
  return t + decay;
}

/** Filtered-noise sweep. shape: 'rise' builds then stops; 'swell' rises and falls. */
function sweep(
  ctx: Ctx,
  out: AudioNode,
  t: number,
  dur: number,
  f0: number,
  f1: number,
  gain: number,
  o: { q?: number; shape?: 'rise' | 'swell'; p0?: number; p1?: number } = {},
): number {
  const n = noise(ctx, t, t + dur + 0.05);
  const bp = filter(ctx, 'bandpass', f0, o.q ?? 1.2);
  bp.frequency.setValueAtTime(f0, t);
  bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = gainNode(ctx);
  g.gain.setValueAtTime(0, t);
  if ((o.shape ?? 'swell') === 'rise') {
    g.gain.linearRampToValueAtTime(gain * 0.25, t + dur * 0.4);
    g.gain.linearRampToValueAtTime(gain, t + dur * 0.92);
    g.gain.linearRampToValueAtTime(0, t + dur);
  } else {
    g.gain.linearRampToValueAtTime(gain, t + dur * 0.45);
    g.gain.exponentialRampToValueAtTime(gain * 0.02, t + dur * 0.97);
    g.gain.linearRampToValueAtTime(0, t + dur);
  }
  let dest: AudioNode = out;
  if (o.p0 !== undefined || o.p1 !== undefined) {
    const sp = ctx.createStereoPanner();
    sp.pan.setValueAtTime(o.p0 ?? 0, t);
    sp.pan.linearRampToValueAtTime(o.p1 ?? 0, t + dur);
    sp.connect(out);
    dest = sp;
  }
  chain(n, bp, g, dest);
  return t + dur;
}

/** Short filtered noise click / tick. */
function click(ctx: Ctx, out: AudioNode, t: number, f: number, gain: number, decay = 0.01, q = 1.2): number {
  const n = noise(ctx, t, t + decay + 0.03);
  const g = gainNode(ctx);
  perc(g.gain, t, gain, 0.0008, decay);
  chain(n, filter(ctx, 'bandpass', f, q), g, out);
  return t + decay;
}

/* ------------------------------------------------------------------ */
/* The sounds                                                         */
/* ------------------------------------------------------------------ */

const join: Voice = (ctx, out, t) => {
  // two rising "bubbles", the second a sixth higher, then a tiny bell sparkle
  click(ctx, out, t, 2600, 0.12, 0.008);
  tone(ctx, out, {
    f: hz('A5'), glideFrom: hz('D5'), glideTime: 0.04, t, gate: 0.02, gain: 0.32,
    env: { a: 0.003, d: 0.05, s: 0.35, r: 0.08 },
  });
  tone(ctx, out, {
    f: hz('Fs6'), glideFrom: hz('A5'), glideTime: 0.035, t: t + 0.07, gate: 0.03, gain: 0.26,
    type: 'triangle', env: { a: 0.003, d: 0.06, s: 0.3, r: 0.12 },
  });
  bell(ctx, out, hz('D6'), t + 0.075, 0.09, 0.26, 0.2);
  return t + 0.35;
};

const sting: Voice = (ctx, out, t) => {
  // short pickup stab on A, then the slam on D major with timpani and a splash,
  // then a rising noise sweep and a high shimmer lifting out of the chord.
  const slam = t + 0.15;
  for (const n of ['E4', 'A4', 'Cs5'] as Note[]) brass(ctx, out, hz(n), t, 0.07, 0.055, { release: 0.06, bright: 1.1 });
  brass(ctx, out, hz('D3'), slam, 0.55, 0.075, { release: 0.95 });
  brass(ctx, out, hz('A3'), slam, 0.55, 0.06, { release: 0.95, p: -0.2 });
  brass(ctx, out, hz('D4'), slam, 0.55, 0.06, { release: 0.95, p: 0.2 });
  brass(ctx, out, hz('Fs4'), slam, 0.55, 0.055, { release: 0.95, p: -0.15, bright: 1.2 });
  brass(ctx, out, hz('A4'), slam, 0.55, 0.05, { release: 0.95, p: 0.15, bright: 1.2 });
  boom(ctx, out, hz('D2'), slam, 0.5, 1.0);
  kick(ctx, out, slam, 0.35, 120, 40, 0.4);
  crash(ctx, out, slam, 0.09, 1.3);
  sweep(ctx, out, slam + 0.1, 1.3, 500, 7000, 0.12, { shape: 'swell', q: 2.2, p0: -0.4, p1: 0.4 });
  bell(ctx, out, hz('Fs5'), slam + 0.32, 0.07, 0.9, -0.3);
  bell(ctx, out, hz('A5'), slam + 0.42, 0.07, 0.9, 0.0);
  bell(ctx, out, hz('D6'), slam + 0.52, 0.08, 1.3, 0.3);
  return t + 1.6;
};

const tick: Voice = (ctx, out, t) => {
  click(ctx, out, t, 5200, 0.3, 0.006, 2);
  tone(ctx, out, { f: hz('A6'), t, gate: 0.004, gain: 0.26, env: { a: 0.002, d: 0.03, s: 0.1, r: 0.03 } });
  return t + 0.08;
};

const lock: Voice = (ctx, out, t) => {
  // latch click → body thunk → a second, higher "seat" click, with a soft D tone confirming
  click(ctx, out, t, 2300, 0.32, 0.012, 1.4);
  const body = osc(ctx, 'sine', 190, t, t + 0.18);
  body.frequency.exponentialRampToValueAtTime(62, t + 0.09);
  const bg = gainNode(ctx);
  perc(bg.gain, t, 0.55, 0.002, 0.14);
  chain(body, bg, out);
  const n = noise(ctx, t, t + 0.06);
  const ng = gainNode(ctx);
  perc(ng.gain, t, 0.18, 0.002, 0.04);
  chain(n, filter(ctx, 'lowpass', 700), ng, out);
  click(ctx, out, t + 0.045, 4200, 0.16, 0.008, 2);
  marimba(ctx, out, hz('D5'), t + 0.03, 0.14, 0.2);
  return t + 0.25;
};

const flip: Voice = (ctx, out, t) => {
  sweep(ctx, out, t, 0.24, 350, 3200, 0.28, { shape: 'rise', q: 1.4, p0: -0.3, p1: 0.2 });
  const hit = t + 0.2;
  click(ctx, out, hit, 3000, 0.12, 0.01);
  bell(ctx, out, hz('A5'), hit, 0.25, 0.9, 0.05);
  bell(ctx, out, hz('D6'), hit + 0.004, 0.11, 0.7, 0.1);
  tone(ctx, out, { f: hz('A4'), t: hit, gate: 0.02, gain: 0.08, type: 'triangle', env: { a: 0.003, d: 0.1, s: 0.2, r: 0.25 } });
  return t + 0.8;
};

const strike: Voice = (ctx, out, t) => {
  // two low, beating saws a semitone apart (A / Bb) with a 28 Hz growl, darkened so it is
  // rude but not painful. A tiny pitch sag at the end makes it comedic.
  const dur = 0.78;
  const end = t + dur + 0.1;
  const lp = filter(ctx, 'lowpass', 1900, 2.5);
  const growl = gainNode(ctx, 0.6);
  const lfo = osc(ctx, 'square', 28, t, end);
  const lfoAmt = gainNode(ctx, 0.4);
  chain(lfo, lfoAmt);
  lfoAmt.connect(growl.gain);
  const amp = gainNode(ctx);
  adsr(amp.gain, t, 0.31, dur - 0.07, { a: 0.012, d: 0.08, s: 0.85, r: 0.07 });
  for (const [f, type] of [[hz('A2'), 'sawtooth'], [hz('As2'), 'sawtooth'], [hz('A3'), 'square']] as [number, OscillatorType][]) {
    const o = osc(ctx, type, f, t, end);
    o.frequency.setValueAtTime(f, t + dur - 0.22);
    o.frequency.exponentialRampToValueAtTime(f * 0.9, t + dur);
    const og = gainNode(ctx, type === 'square' ? 0.35 : 0.6);
    chain(o, og, lp);
  }
  chain(lp, growl, amp, out);
  return t + 0.9;
};

const whoosh: Voice = (ctx, out, t) => {
  sweep(ctx, out, t, 0.5, 280, 4200, 0.75, { q: 1.1, shape: 'swell', p0: -0.7, p1: 0.7 });
  sweep(ctx, out, t + 0.03, 0.42, 900, 9000, 0.22, { q: 3, shape: 'swell', p0: -0.5, p1: 0.6 });
  return t + 0.5;
};

const drumroll: Voice = (ctx, out, t) => {
  // accelerating, swelling snare roll over a timpani rumble; stops dead so the reveal can land
  const r = mulberry32(42);
  const len = 2.0;
  let x = 0;
  let i = 0;
  while (x < len - 0.04) {
    const k = x / len;
    const gain = 0.06 + 0.24 * Math.pow(k, 1.6);
    const jitter = (r() - 0.5) * 0.006;
    snare(ctx, out, t + x + jitter, gain * (i % 2 ? 0.82 : 1), 0.07 + 0.03 * k, i % 2 ? 0.12 : -0.12);
    x += 0.075 - 0.037 * k;
    i++;
  }
  // timpani rumble: rapid soft low strokes, crescendo, cut off with the roll
  const rumble = osc(ctx, 'sine', hz('D2'), t, t + len + 0.05);
  const rlp = gainNode(ctx);
  rlp.gain.setValueAtTime(0, t);
  rlp.gain.linearRampToValueAtTime(0.05, t + 0.4);
  rlp.gain.linearRampToValueAtTime(0.16, t + len - 0.06);
  rlp.gain.linearRampToValueAtTime(0, t + len);
  const trem = gainNode(ctx, 0.7);
  const tl = osc(ctx, 'sine', 14, t, t + len + 0.05);
  const td = gainNode(ctx, 0.3);
  chain(tl, td);
  td.connect(trem.gain);
  const rumble2 = osc(ctx, 'triangle', hz('D3'), t, t + len + 0.05);
  const r2g = gainNode(ctx, 0.45);
  chain(rumble2, r2g, trem);
  chain(rumble, trem, rlp, out);
  return t + len;
};

const reveal: Voice = (ctx, out, t) => {
  kick(ctx, out, t, 0.38, 110, 36, 0.7);
  boom(ctx, out, hz('D2'), t, 0.34, 1.5);
  crash(ctx, out, t, 0.15, 2.15);
  const gate = 0.95;
  brass(ctx, out, hz('D3'), t, gate, 0.048, { release: 1.2 });
  brass(ctx, out, hz('A3'), t, gate, 0.04, { release: 1.2, p: -0.25 });
  brass(ctx, out, hz('D4'), t, gate, 0.04, { release: 1.2, p: 0.25 });
  brass(ctx, out, hz('Fs4'), t, gate, 0.036, { release: 1.2, p: -0.1, bright: 1.2 });
  brass(ctx, out, hz('A4'), t, gate, 0.032, { release: 1.2, p: 0.1, bright: 1.2 });
  brass(ctx, out, hz('D5'), t, gate, 0.028, { release: 1.2, bright: 1.3 });
  bell(ctx, out, hz('D6'), t + 0.01, 0.1, 2.0, 0);
  bell(ctx, out, hz('A6'), t + 0.09, 0.05, 1.6, 0.3);
  return t + 2.2;
};

const correct: Voice = (ctx, out, t) => {
  // D – F# – A – D up the triad, then a high F# sparkle on top, panned left to right
  const seq: [Note, number][] = [['D5', 0], ['Fs5', 0.075], ['A5', 0.15], ['D6', 0.225], ['Fs6', 0.33]];
  seq.forEach(([n, dt], i) => {
    const last = i === seq.length - 1;
    bell(ctx, out, hz(n), t + dt, last ? 0.15 : 0.2, last ? 1.0 : 0.6, -0.4 + i * 0.2);
    marimba(ctx, out, hz(n) / 2, t + dt, 0.13, 0.25, -0.4 + i * 0.2);
  });
  tone(ctx, out, { f: hz('D4'), t: t + 0.225, gate: 0.25, gain: 0.09, type: 'triangle', env: { a: 0.01, d: 0.2, s: 0.4, r: 0.35 } });
  return t + 1.0;
};

/** Muted-trombone note: brassy saw, plunger "wah" on the filter, optional droop + wobble. */
function trombone(ctx: Ctx, out: AudioNode, f: number, t: number, gate: number, gain: number, droopTo?: number): number {
  const end = t + gate + 0.2;
  const lp = filter(ctx, 'lowpass', 400, 4);
  lp.frequency.setValueAtTime(380, t);
  lp.frequency.exponentialRampToValueAtTime(1500, t + 0.07);
  lp.frequency.exponentialRampToValueAtTime(650, t + Math.min(gate, 0.3));
  const amp = gainNode(ctx);
  adsr(amp.gain, t, gain, gate, { a: 0.03, d: 0.1, s: 0.8, r: 0.12 });
  const o = osc(ctx, 'sawtooth', f, t, end);
  o.detune.setValueAtTime(-60, t);
  o.detune.linearRampToValueAtTime(0, t + 0.06);
  const o2 = osc(ctx, 'sawtooth', f, t, end, 6);
  if (droopTo) {
    for (const v of [o, o2]) {
      v.frequency.setValueAtTime(f, t + 0.12);
      v.frequency.exponentialRampToValueAtTime(droopTo, t + gate);
    }
    // the sad wobble, and the wah opening and closing with it
    const lfo = osc(ctx, 'sine', 5.2, t, end);
    const depth = gainNode(ctx);
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(28, t + 0.35);
    chain(lfo, depth);
    depth.connect(o.detune);
    depth.connect(o2.detune);
    const wah = gainNode(ctx, 7);
    lfo.connect(wah);
    wah.connect(lp.frequency);
  }
  o.connect(lp);
  o2.connect(lp);
  chain(lp, amp, out);
  return end;
}

const wrong: Voice = (ctx, out, t) => {
  // B minor, falling: A3, F#3, then D3 sagging toward C#3 with a wobble
  trombone(ctx, out, hz('A3'), t, 0.2, 0.17);
  trombone(ctx, out, hz('Fs3'), t + 0.25, 0.2, 0.17);
  trombone(ctx, out, hz('D3'), t + 0.5, 0.58, 0.19, hz('Cs3'));
  return t + 1.2;
};

const bust: Voice = (ctx, out, t) => {
  // "bwomp": square falling an octave and a half through a closing filter, then a rubber stamp
  const o = osc(ctx, 'square', hz('A3'), t, t + 0.4);
  o.frequency.setValueAtTime(hz('A3'), t + 0.03);
  o.frequency.exponentialRampToValueAtTime(hz('D2'), t + 0.33);
  const lp = filter(ctx, 'lowpass', 1400, 5);
  lp.frequency.setValueAtTime(1600, t);
  lp.frequency.exponentialRampToValueAtTime(220, t + 0.34);
  const g = gainNode(ctx);
  adsr(g.gain, t, 0.18, 0.26, { a: 0.012, d: 0.06, s: 0.8, r: 0.07 });
  chain(o, lp, g, out);
  const st = t + 0.38;
  kick(ctx, out, st, 0.4, 95, 42, 0.22);
  const n = noise(ctx, st, st + 0.12);
  const ng = gainNode(ctx);
  perc(ng.gain, st, 0.28, 0.002, 0.08);
  chain(n, filter(ctx, 'lowpass', 500), ng, out);
  click(ctx, out, st, 1700, 0.25, 0.018, 3);
  return t + 0.7;
};

const countup: Voice = (ctx, out, t) => {
  // D major scale up an octave, crisp square blips with a soft filter
  const notes: Note[] = ['D5', 'E5', 'Fs5', 'G5', 'A5', 'B5', 'Cs6', 'D6'];
  notes.forEach((n, i) => {
    const tt = t + i * 0.058;
    tone(ctx, out, {
      f: hz(n), t: tt, gate: 0.02, gain: 0.18 + i * 0.012, type: 'square', lp: 3800,
      env: { a: 0.002, d: 0.03, s: 0.3, r: 0.05 }, pan: -0.3 + i * 0.08,
    });
    tone(ctx, out, { f: hz(n) * 2, t: tt, gate: 0.01, gain: 0.08, env: { a: 0.002, d: 0.03, s: 0.2, r: 0.04 } });
  });
  bell(ctx, out, hz('D6'), t + 8 * 0.058, 0.14, 0.2, 0.3);
  return t + 0.6;
};

/** One "lub" of a heartbeat: felt sub thump plus an audible ~110 Hz knock for small speakers. */
function thump(ctx: Ctx, out: AudioNode, t: number, gain: number) {
  const o = osc(ctx, 'sine', 70, t, t + 0.2);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  const g = gainNode(ctx);
  perc(g.gain, t, gain * 0.8, 0.012, 0.16);
  chain(o, g, out);
  // the part a TV speaker can actually reproduce: a muffled 150 Hz knock with a soft felt edge
  const o2 = osc(ctx, 'triangle', 165, t, t + 0.14);
  o2.frequency.exponentialRampToValueAtTime(98, t + 0.09);
  const g2 = gainNode(ctx);
  perc(g2.gain, t, gain * 0.75, 0.006, 0.1);
  chain(o2, filter(ctx, 'lowpass', 480), g2, out);
  const n = noise(ctx, t, t + 0.06);
  const ng = gainNode(ctx);
  perc(ng.gain, t, gain * 0.22, 0.004, 0.035);
  chain(n, filter(ctx, 'lowpass', 600), ng, out);
}

const heartbeat: Voice = (ctx, out, t) => {
  thump(ctx, out, t, 0.6);
  thump(ctx, out, t + 0.2, 0.42);
  return t + 0.8;
};

/** One burst of an electromechanical bell: a hammer at 22 Hz alternating between two gongs. */
function trill(ctx: Ctx, out: AudioNode, t: number, dur: number, gain: number) {
  const gongs: [number, number][] = [[hz('D6'), -0.15], [hz('E6') * 1.012, 0.15]];
  const rate = 22;
  gongs.forEach(([f, p], gi) => {
    const dest = pan(ctx, out, p);
    const env = gainNode(ctx);
    env.gain.setValueAtTime(0, t);
    const strikes = Math.floor(dur * rate);
    for (let s = 0; s < strikes; s++) {
      if (s % 2 !== gi) continue;
      const st = t + s / rate;
      env.gain.setTargetAtTime(1, st, 0.0015);
      env.gain.setTargetAtTime(0.22, st + 0.006, 0.03);
    }
    const tail = t + strikes / rate;
    env.gain.setTargetAtTime(0, tail, 0.09);
    const end = tail + 0.6;
    const g = gainNode(ctx, gain);
    // bell partials (inharmonic), metallic but not shrill
    for (const [ratio, amp] of [[1, 1], [2.32, 0.4], [4.1, 0.18], [5.9, 0.08]] as [number, number][]) {
      const o = osc(ctx, 'sine', f * ratio, t, end);
      const og = gainNode(ctx, amp);
      chain(o, og, env);
    }
    chain(env, g, dest);
  });
  // the hammer's mechanical rattle
  const n = noise(ctx, t, t + dur + 0.05);
  const rg = gainNode(ctx);
  rg.gain.setValueAtTime(0, t);
  rg.gain.linearRampToValueAtTime(gain * 0.25, t + 0.02);
  rg.gain.setValueAtTime(gain * 0.25, t + dur - 0.03);
  rg.gain.linearRampToValueAtTime(0, t + dur);
  const am = gainNode(ctx, 0.5);
  const lfo = osc(ctx, 'square', rate, t, t + dur);
  const lfoAmt = gainNode(ctx, 0.5);
  chain(lfo, lfoAmt);
  lfoAmt.connect(am.gain);
  chain(n, filter(ctx, 'bandpass', 2800, 2), am, rg, out);
}

const ring: Voice = (ctx, out, t) => {
  trill(ctx, out, t, 0.62, 0.2);
  trill(ctx, out, t + 0.9, 0.62, 0.2);
  return t + 2.0;
};

const jingle: Voice = (ctx, out, t) => {
  // Original tiptoe melody in B minor, 0.18 s per eighth, ending on an unresolved F# major
  // "question" chord, a slide-whistle lift and one bright "!" stab.
  const e = 0.18;
  const mel: [Note, number, number][] = [
    ['B4', 0, 0.5], ['D5', 1, 0.5], ['Fs5', 2, 0.8],
    ['E5', 4, 0.5], ['D5', 5, 0.5], ['Cs5', 6, 0.8],
    ['D5', 8, 0.5], ['E5', 8.5, 0.4], ['Fs5', 9, 0.5], ['As4', 10, 0.8],
  ];
  for (const [n, pos] of mel) {
    marimba(ctx, out, hz(n), t + pos * e, 0.26, 0.34, 0.1);
    tone(ctx, out, {
      f: hz(n), t: t + pos * e, gate: 0.05, gain: 0.05, type: 'square', lp: 2400,
      env: { a: 0.003, d: 0.06, s: 0.2, r: 0.06 }, pan: 0.1,
    });
  }
  // pizzicato bass, tiptoeing on the beat
  const bass: [Note, number][] = [['B2', 0], ['Fs2', 2], ['B2', 4], ['Fs2', 6], ['G2', 8], ['Fs2', 10]];
  for (const [n, pos] of bass) {
    tone(ctx, out, {
      f: hz(n), t: t + pos * e, gate: 0.05, gain: 0.22, type: 'triangle', lp: 900,
      env: { a: 0.004, d: 0.12, s: 0.15, r: 0.1 }, pan: -0.15,
    });
  }
  // woodblock on the off-beats
  for (let pos = 1; pos < 11; pos += 2) {
    const tt = t + pos * e;
    tone(ctx, out, { f: 1650, t: tt, gate: 0.005, gain: 0.07, env: { a: 0.001, d: 0.03, s: 0.05, r: 0.02 }, pan: 0.35 });
    click(ctx, out, tt, 2400, 0.05, 0.008, 3);
  }
  // slide whistle up into the question
  const sw = t + 10.6 * e;
  const w = osc(ctx, 'sine', hz('Fs4'), sw, sw + 0.32);
  w.frequency.exponentialRampToValueAtTime(hz('Cs6'), sw + 0.28);
  const wv = osc(ctx, 'sine', 6, sw, sw + 0.32);
  const wd = gainNode(ctx, 18);
  chain(wv, wd);
  wd.connect(w.detune);
  const wg = gainNode(ctx);
  adsr(wg.gain, sw, 0.1, 0.24, { a: 0.03, d: 0.05, s: 0.9, r: 0.05 });
  chain(w, wg, pan(ctx, out, 0.2));
  // "?!": F# major stab (F#, A#, C#) on the last beat, staccato and bright
  const q = t + 12 * e;
  for (const n of ['Fs4', 'As4', 'Cs5', 'Fs5'] as Note[]) {
    marimba(ctx, out, hz(n), q, 0.12, 0.45);
    brass(ctx, out, hz(n), q, 0.08, 0.03, { release: 0.12, bright: 1.3 });
  }
  tone(ctx, out, { f: hz('Fs2'), t: q, gate: 0.08, gain: 0.25, type: 'triangle', lp: 800, env: { a: 0.004, d: 0.15, s: 0.2, r: 0.15 } });
  snare(ctx, out, q, 0.12, 0.08);
  return t + 2.5;
};

const drink: Voice = (ctx, out, t) => {
  // party air horn: three blasts (short, short, long) of a stacked D-major cluster,
  // band-limited and level-capped so it is cheeky rather than painful
  const blasts: [number, number][] = [[0, 0.14], [0.22, 0.14], [0.46, 0.8]];
  for (const [dt, len] of blasts) {
    const tt = t + dt;
    const end = tt + len + 0.12;
    const lp = filter(ctx, 'lowpass', 2600, 1.2);
    const hp = filter(ctx, 'highpass', 160);
    const amp = gainNode(ctx);
    adsr(amp.gain, tt, 0.16, len, { a: 0.015, d: 0.06, s: 0.85, r: 0.1 });
    for (const [n, det] of [['A3', -6], ['D4', 4], ['Fs4', -3], ['A4', 7]] as [Note, number][]) {
      const o = osc(ctx, 'sawtooth', hz(n), tt, end, det - 80);
      o.detune.linearRampToValueAtTime(det, tt + 0.05);
      if (len > 0.5) {
        o.detune.setValueAtTime(det, tt + len - 0.3);
        o.detune.linearRampToValueAtTime(det + 70, tt + len);
      }
      o.connect(hp);
    }
    chain(hp, lp, amp, out);
  }
  // a little whistle siren "whoop" riding on top of the long blast
  const s0 = t + 0.5;
  const s = osc(ctx, 'triangle', hz('D5'), s0, s0 + 0.8);
  s.frequency.setValueAtTime(hz('D5'), s0);
  s.frequency.linearRampToValueAtTime(hz('A5'), s0 + 0.35);
  s.frequency.linearRampToValueAtTime(hz('D6'), s0 + 0.7);
  const sg = gainNode(ctx);
  adsr(sg.gain, s0, 0.06, 0.62, { a: 0.05, d: 0.1, s: 0.8, r: 0.1 });
  chain(s, sg, pan(ctx, out, 0.25));
  return t + 1.4;
};

const fanfare: Voice = (ctx, out, t) => {
  // I – I – IV/I – V – I(big) in D major. Top line A4 A4 B4 C#5 → D5 (original voicing).
  const hits: [number, number, Note[], Note, number][] = [
    // [time, gate, chord, bass, gain]
    [0.0, 0.12, ['D4', 'Fs4', 'A4'], 'D2', 0.05],
    [0.2, 0.12, ['D4', 'Fs4', 'A4'], 'D2', 0.05],
    [0.4, 0.3, ['D4', 'G4', 'B4'], 'G2', 0.052],
    [0.8, 0.3, ['E4', 'A4', 'Cs5'], 'A2', 0.054],
  ];
  for (const [dt, gate, chord, b, g] of hits) {
    chord.forEach((n, i) => brass(ctx, out, hz(n), t + dt, gate, g, { release: 0.12, p: (i - 1) * 0.25 }));
    brass(ctx, out, hz(b), t + dt, gate, 0.06, { release: 0.12, bright: 0.8 });
    boom(ctx, out, hz(b) * 2, t + dt, 0.22, 0.35);
  }
  const big = t + 1.2;
  const final: [Note, number, number][] = [
    ['D3', 0.06, 0], ['A3', 0.05, -0.3], ['D4', 0.05, 0.3], ['Fs4', 0.045, -0.15],
    ['A4', 0.045, 0.15], ['D5', 0.045, 0],
  ];
  for (const [n, g, p] of final) brass(ctx, out, hz(n), big, 1.2, g, { release: 0.55, p, bright: 1.1 });
  brass(ctx, out, hz('D2'), big, 1.2, 0.06, { release: 0.55, bright: 0.7 });
  boom(ctx, out, hz('D2'), big, 0.4, 1.2);
  crash(ctx, out, big, 0.12, 1.7);
  // timpani roll into the final hit
  for (let i = 0; i < 6; i++) boom(ctx, out, hz('A1') * 2, t + 0.95 + i * 0.04, 0.05 + i * 0.02, 0.15);
  bell(ctx, out, hz('D6'), big + 0.02, 0.08, 1.5, 0.2);
  bell(ctx, out, hz('Fs6'), big + 0.3, 0.05, 1.2, -0.2);
  return t + 3.0;
};

const VOICES: Record<Sfx, Voice> = {
  join, sting, tick, lock, flip, strike, whoosh, drumroll, reveal,
  correct, wrong, bust, countup, heartbeat, ring, jingle, drink, fanfare,
};

/* ------------------------------------------------------------------ */
/* Offline rendering                                                  */
/* ------------------------------------------------------------------ */

/** For offline testing: render one sound into a given context. Returns its duration in seconds. */
export function renderInto(ctx: BaseAudioContext, dest: AudioNode, name: Sfx, t0: number): number {
  const bus = getBus(ctx, dest);
  return VOICES[name](ctx, bus.input, t0) - t0;
}

/* ------------------------------------------------------------------ */
/* Live playback                                                      */
/* ------------------------------------------------------------------ */

let live: AudioContext | null = null;
let liveBus: Bus | null = null;
let masterVolume = 1;
let unlocking: Promise<void> | null = null;

export function unlockAudio(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (live && live.state === 'running') return Promise.resolve();
  if (unlocking) return unlocking;
  unlocking = (async () => {
    try {
      if (!live) {
        const AC: typeof AudioContext | undefined =
          window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        // 'playback' asks for a bigger output buffer: a few ms more delay, but no crackle or dropouts
        // when the laptop is busy casting the TV tab and redrawing the screen.
        live = new AC({ latencyHint: 'playback' });
        liveBus = getBus(live, live.destination);
        liveBus.out.gain.value = masterVolume;
      }
      // a silent one-sample buffer nudges iOS Safari into actually starting output
      const b = live.createBuffer(1, 1, live.sampleRate);
      const s = live.createBufferSource();
      s.buffer = b;
      s.connect(live.destination);
      s.start();
      if (live.state !== 'running') await live.resume();
    } catch {
      /* stay locked; play() will no-op */
    } finally {
      unlocking = null;
    }
  })();
  return unlocking;
}

export function isUnlocked(): boolean {
  return !!live && live.state === 'running';
}

export function play(name: Sfx, opts?: { volume?: number }): void {
  if (!live || !liveBus || !VOICES[name]) return;
  if (live.state !== 'running') {
    if (live.state === 'suspended') void live.resume().catch(() => {});
    return;
  }
  try {
    const ctx = live;
    const g = gainNode(ctx, Math.max(0, Math.min(1.5, opts?.volume ?? 1)));
    g.connect(liveBus.input);
    const t = ctx.currentTime + 0.04; // a little headroom so a busy main thread never clips the attack
    const dur = VOICES[name](ctx, g, t) - t;
    setTimeout(() => g.disconnect(), (dur + 1.5) * 1000);
  } catch {
    /* never throw from a sound effect */
  }
}

export function setMasterVolume(v: number): void {
  masterVolume = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 1));
  if (live && liveBus) {
    const p = liveBus.out.gain;
    const now = live.currentTime;
    p.cancelScheduledValues(now);
    p.setValueAtTime(p.value, now);
    p.linearRampToValueAtTime(masterVolume, now + 0.08);
  }
}

/* ------------------------------------------------------------------ */
/* Loops (lookahead scheduler)                                        */
/* ------------------------------------------------------------------ */

interface LoopInst {
  gain: GainNode;
  next: number;
  step: number;
  sources: AudioScheduledSourceNode[];
  r: () => number;
}

interface LoopDef {
  stepDur: number;
  steps: number;
  level: number;
  /** Continuous layers (drones etc). Return the sources so they can be stopped. */
  begin?: (ctx: Ctx, out: AudioNode, t: number) => AudioScheduledSourceNode[];
  step: (ctx: Ctx, out: AudioNode, t: number, i: number, inst: LoopInst) => void;
}

// Lobby: 100 bpm, 16th-note grid, 4 bars: Dmaj9 – Bm9 – Gmaj9 – A9sus4
const LOBBY_CHORDS: { bass: Note; ep: Note[] }[] = [
  { bass: 'D2', ep: ['Fs3', 'A3', 'Cs4', 'E4'] },
  { bass: 'B1', ep: ['Fs3', 'A3', 'Cs4', 'D4'] },
  { bass: 'G2', ep: ['Fs3', 'A3', 'B3', 'D4'] },
  { bass: 'A1', ep: ['G3', 'B3', 'D4', 'E4'] },
];

const LOOPS: Record<Loop, LoopDef> = {
  lobby: {
    stepDur: 60 / 100 / 4,
    steps: 64,
    level: 0.45,
    step(ctx, out, t, i, inst) {
      const bar = Math.floor(i / 16);
      const pos = i % 16;
      const ch = LOBBY_CHORDS[bar];
      const sixteenth = 60 / 100 / 4;
      // soft kick: 1, 3, and a lazy pickup on the "a" of 3 in bars 2 and 4
      if (pos === 0 || pos === 8) kick(ctx, out, t, 0.32, 110, 44, 0.3);
      if (pos === 11 && bar % 2 === 1) kick(ctx, out, t, 0.16, 105, 44, 0.22);
      // cross-stick on 2 and 4, very quiet
      if (pos === 4 || pos === 12) click(ctx, out, t, 1900, 0.06, 0.03, 4);
      // shaker 16ths, off-beat accents, a touch of human jitter
      const acc = pos % 4 === 2 ? 0.05 : pos % 2 === 1 ? 0.018 : 0.028;
      shaker(ctx, out, t + (inst.r() - 0.5) * 0.006, acc * (0.85 + inst.r() * 0.3), 0.3);
      // bass: root on 1, pushed root before 3, fifth-ish walk
      if (pos === 0) tone(ctx, out, { f: hz(ch.bass), t, gate: sixteenth * 5, gain: 0.2, type: 'triangle', lp: 500, env: { a: 0.01, d: 0.3, s: 0.6, r: 0.12 } });
      if (pos === 7) tone(ctx, out, { f: hz(ch.bass), t, gate: sixteenth * 2, gain: 0.16, type: 'triangle', lp: 500, env: { a: 0.01, d: 0.2, s: 0.5, r: 0.1 } });
      if (pos === 10) tone(ctx, out, { f: hz(ch.bass) * 2, t, gate: sixteenth * 4, gain: 0.12, type: 'triangle', lp: 500, env: { a: 0.01, d: 0.2, s: 0.5, r: 0.15 } });
      // EP comping: on 1 (long), and pushed on the "and" of 2
      if (pos === 0 || pos === 6) {
        const gate = pos === 0 ? sixteenth * 5 : sixteenth * 8;
        ch.ep.forEach((n, k) => epiano(ctx, out, hz(n), t + k * 0.008, gate, 0.05, (k - 1.5) * 0.18));
      }
      // a two-note answer in the last bar so the loop breathes back to the top
      if (bar === 3 && pos === 12) epiano(ctx, out, hz('A4'), t, sixteenth * 1.5, 0.045, 0.3);
      if (bar === 3 && pos === 14) epiano(ctx, out, hz('Cs5'), t, sixteenth * 2, 0.045, 0.3);
    },
  },
  suspense: {
    stepDur: 0.3,
    steps: 32,
    level: 0.5,
    begin(ctx, out, t) {
      // low D pedal with fifth, pulsing at 100 bpm through a breathing lowpass
      const srcs: AudioScheduledSourceNode[] = [];
      const lp = filter(ctx, 'lowpass', 260, 3);
      const pulse = gainNode(ctx, 0.62);
      const fadeIn = gainNode(ctx);
      fadeIn.gain.setValueAtTime(0, t);
      fadeIn.gain.linearRampToValueAtTime(0.11, t + 1.2);
      chain(lp, pulse, fadeIn, out);
      const far = 3600;
      for (const [f, type, d] of [
        [hz('D2'), 'sawtooth', -6], [hz('D2'), 'sawtooth', 6], [hz('A2'), 'sawtooth', 3], [hz('D1'), 'sine', 0],
      ] as [number, OscillatorType, number][]) {
        const o = osc(ctx, type, f, t, t + far, d);
        const og = gainNode(ctx, type === 'sine' ? 1.4 : 0.5);
        chain(o, og, lp);
        srcs.push(o);
      }
      const pl = osc(ctx, 'sine', 1 / 0.6, t, t + far);
      const pd = gainNode(ctx, 0.36);
      chain(pl, pd);
      pd.connect(pulse.gain);
      const fl = osc(ctx, 'sine', 0.07, t, t + far);
      const fd = gainNode(ctx, 120);
      chain(fl, fd);
      fd.connect(lp.frequency);
      srcs.push(pl, fl);
      return srcs;
    },
    step(ctx, out, t, i) {
      // slow heartbeat every 1.2 s
      if (i % 4 === 0) {
        thump(ctx, out, t, 0.42);
        thump(ctx, out, t + 0.2, 0.3);
      }
      // quiet clock tick on the off-beats
      if (i % 2 === 1) click(ctx, out, t, 3800, 0.03, 0.006, 3);
      // occasional high shimmer: sus2 cluster, then a tenser C#/D rub on the second pass
      if (i === 6 || i === 22) {
        const cluster: Note[] = i === 6 ? ['D6', 'E6', 'A6'] : ['Cs6', 'D6', 'Fs6'];
        cluster.forEach((n, k) => {
          const o = osc(ctx, 'sine', hz(n), t, t + 3.2, (k - 1) * 4);
          const g = gainNode(ctx);
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.018, t + 1.3);
          g.gain.linearRampToValueAtTime(0, t + 3.1);
          const trem = gainNode(ctx, 0.7);
          const tl = osc(ctx, 'sine', 4.5 + k * 0.7, t, t + 3.2);
          const td = gainNode(ctx, 0.3);
          chain(tl, td);
          td.connect(trem.gain);
          chain(o, trem, g, pan(ctx, out, (k - 1) * 0.6));
        });
      }
    },
  },
  ringing: {
    stepDur: 3.0,
    steps: 1,
    level: 1,
    step(ctx, out, t) {
      ring(ctx, out, t);
    },
  },
};

/** Notes are queued this far ahead, so a stalled tab (casting, a busy redraw) can't starve the music. */
const LOOKAHEAD = 1.0;
const activeLoops = new Map<Loop, LoopInst>();
let timer: ReturnType<typeof setInterval> | null = null;

function schedule() {
  const ctx = live;
  if (!ctx) return;
  const now = ctx.currentTime;
  const horizon = now + LOOKAHEAD;
  activeLoops.forEach((inst, name) => {
    const def = LOOPS[name];
    // after a stall (background tab), skip ahead instead of firing a burst of late notes
    if (inst.next < now - 0.05) {
      const missed = Math.ceil((now - inst.next) / def.stepDur);
      inst.next += missed * def.stepDur;
      inst.step += missed;
    }
    while (inst.next < horizon) {
      try {
        def.step(ctx, inst.gain, inst.next, inst.step % def.steps, inst);
      } catch {
        /* keep the scheduler alive */
      }
      inst.step++;
      inst.next += def.stepDur;
    }
  });
}

function holdParam(p: AudioParam, now: number) {
  const anyP = p as AudioParam & { cancelAndHoldAtTime?: (t: number) => AudioParam };
  if (typeof anyP.cancelAndHoldAtTime === 'function') anyP.cancelAndHoldAtTime(now);
  else {
    p.cancelScheduledValues(now);
    p.setValueAtTime(p.value, now);
  }
}

export function startLoop(name: Loop): void {
  if (!live || !liveBus || live.state !== 'running' || !LOOPS[name]) return;
  if (activeLoops.has(name)) return;
  const ctx = live;
  const def = LOOPS[name];
  const now = ctx.currentTime;
  const gain = gainNode(ctx);
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(def.level, now + 0.6);
  gain.connect(liveBus.input);
  const t = now + 0.05;
  let sources: AudioScheduledSourceNode[] = [];
  try {
    sources = def.begin ? def.begin(ctx, gain, t) : [];
  } catch {
    sources = [];
  }
  activeLoops.set(name, { gain, next: t, step: 0, sources, r: mulberry32(99) });
  schedule();
  if (!timer) timer = setInterval(schedule, 120);
}

export function stopLoop(name?: Loop): void {
  const names = name ? [name] : Array.from(activeLoops.keys());
  for (const n of names) {
    const inst = activeLoops.get(n);
    if (!inst) continue;
    activeLoops.delete(n);
    if (!live) continue;
    const now = live.currentTime;
    holdParam(inst.gain.gain, now);
    inst.gain.gain.linearRampToValueAtTime(0, now + 0.5);
    for (const s of inst.sources) {
      try {
        s.stop(now + 0.55);
      } catch {
        /* already stopped */
      }
    }
    const g = inst.gain;
    setTimeout(() => {
      try {
        g.disconnect();
      } catch {
        /* ignore */
      }
    }, 800);
  }
  if (activeLoops.size === 0 && timer) {
    clearInterval(timer);
    timer = null;
  }
}
