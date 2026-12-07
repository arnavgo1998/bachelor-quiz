'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { post } from '@/lib/client';
import { COLOURS, DEFAULT_FRIENDS, GROOM } from '@/lib/types';
import { Toast } from '@/components/ui';
import { uploadSelfie } from '@/lib/selfie';

export default function Join() {
  const router = useRouter();
  const [me, setMe] = useState<string | null>(null);
  // The host can add, rename and remove players in Backstage, so the list comes from the server.
  const [everyone, setEveryone] = useState<string[]>([...DEFAULT_FRIENDS, GROOM]);
  const [name, setName] = useState<string | null>(null);
  const [colour, setColour] = useState(COLOURS[1]);
  const [pin, setPin] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [selfie, setSelfie] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/state?view=play', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => {
        setMe(j.view?.me ?? null);
        if (Array.isArray(j.view?.players)) setEveryone(j.view.players.map((p: { name: string }) => p.name));
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const join = async () => {
    if (!name) return setToast('Pick your name first');
    setBusy(true);
    try {
      await post('/api/login', { kind: 'player', name, colour, pin });
      if (selfie) { try { await uploadSelfie(selfie); } catch { setToast('Selfie didn’t upload. Tap your face at the top of the next screen to retry.'); } }
      router.push('/play');
    } catch (e) {
      setToast((e as Error).message);
      setBusy(false);
    }
  };

  /** Already joined: a selfie picked here is uploaded before going back to the game. */
  const continueAsMe = async () => {
    if (selfie && (!name || name === me)) {
      setBusy(true);
      try { await uploadSelfie(selfie); } catch { setBusy(false); return setToast('That selfie didn’t upload. Try another photo.'); }
    }
    router.push('/play');
  };

  const isGroom = name === GROOM;
  const selfiePicker = (
    <label style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 12, borderRadius: 16, background: 'var(--panel)', cursor: 'pointer' }}>
      <span className="face" style={{ width: 64, height: 64, background: colour, fontSize: 28, boxShadow: '0 0 0 3px var(--marigold)' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {preview ? <img src={preview} alt="" /> : (name ?? me ?? '?')[0]}
      </span>
      <span style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontWeight: 800, fontSize: 17 }}>{preview ? 'Looking good. Tap to retake' : 'Snap a selfie'}</span>
        <span className="muted" style={{ fontSize: 13 }}>Optional, but way more fun on the big screen</span>
      </span>
      <input type="file" accept="image/*" capture="user" className="sr" onChange={(e) => { const f = e.target.files?.[0] ?? null; setSelfie(f); setPreview(f ? URL.createObjectURL(f) : null); }} />
    </label>
  );
  return (
    <main className="phone" style={{ overflow: 'hidden' }}>
      <div className="sun" style={{ position: 'absolute', right: -70, top: -40, width: 230, height: 230, opacity: 0.9 }} aria-hidden="true" />
      <div style={{ position: 'relative', marginTop: 34, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span className="kicker">The bachelor quiz</span>
        <h1 className="display shadow-coral" style={{ fontSize: 50, lineHeight: 0.95 }}>{GROOM}&apos;s<br />Last Quiz</h1>
      </div>

      {me && (
        <div className="card-gold" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div className="mono" style={{ fontSize: 12, letterSpacing: '0.14em' }}>YOU&apos;RE IN AS</div>
            <div style={{ fontSize: 24, fontWeight: 800 }}>{me}</div>
          </div>
          <button className="btn btn-coral" style={{ width: 'auto', boxShadow: 'none' }} disabled={busy} onClick={continueAsMe}>{selfie ? 'Save selfie & continue' : 'Continue'}</button>
        </div>
      )}

      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700 }}>{me ? 'Not you? Pick your name' : 'Who are you?'}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          {everyone.map((n) => {
            const on = name === n;
            const g = n === GROOM;
            return (
              <button
                key={n}
                type="button"
                aria-pressed={on}
                onClick={() => setName(n)}
                style={{
                  height: 50, borderRadius: 12, border: 0, fontSize: 16, fontWeight: 700,
                  gridColumn: g ? 'span 3' : undefined,
                  background: on ? (g ? 'var(--marigold)' : 'var(--cream)') : g ? 'transparent' : 'var(--panel)',
                  color: on ? 'var(--night)' : g ? 'var(--marigold)' : 'var(--cream)',
                  boxShadow: g && !on ? 'inset 0 0 0 2px var(--marigold)' : undefined,
                }}
              >
                {g ? `${GROOM} (the groom)` : n}
              </button>
            );
          })}
        </div>
      </section>

      {isGroom ? (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label htmlFor="pin" style={{ fontSize: 16, fontWeight: 700 }}>Groom PIN</label>
          <input id="pin" className="field" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="Ask the host" />
          <span className="muted" style={{ fontSize: 13 }}>So nobody can sneak into your answers.</span>
          <h2 style={{ fontSize: 16, fontWeight: 700, marginTop: 6 }}>Your face on the TV</h2>
          {selfiePicker}
        </section>
      ) : (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ fontSize: 16, fontWeight: 700 }}>Your face on the TV</h2>
          {selfiePicker}
          <h2 style={{ fontSize: 14, fontWeight: 700, color: 'var(--muted)' }}>No selfie? Pick a colour</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 10 }}>
            {COLOURS.slice(0, 6).map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Colour ${c}`}
                aria-pressed={colour === c}
                onClick={() => setColour(c)}
                className="avatar"
                style={{ width: '100%', aspectRatio: '1', border: 0, background: c, fontSize: 24, boxShadow: colour === c ? '0 0 0 3px var(--night), 0 0 0 6px var(--cream)' : undefined }}
              >
                {(name ?? '?')[0]}
              </button>
            ))}
          </div>
        </section>
      )}

      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <button className="btn btn-coral" disabled={busy || !name} onClick={join}>
          {name ? (isGroom ? 'Enter the groom portal' : `Join as ${name}`) : 'Pick your name'}
        </button>
        <span className="muted" style={{ fontSize: 13, textAlign: 'center' }}>
          Phone locked or browser closed? Reopen the link and you&apos;re straight back in.
        </span>
        <a href="/backstage" className="mono" style={{ fontSize: 12, textAlign: 'center', color: 'var(--muted)' }}>Backstage</a>
      </div>
      <Toast msg={toast} />
    </main>
  );
}
