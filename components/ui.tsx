'use client';
import { useEffect, useState } from 'react';
import { drinkUnit } from '@/lib/logic';
import type { View } from '@/lib/view';

export function Avatar({ view, name, size = 40, ring }: { view: View; name: string; size?: number; ring?: string }) {
  const p = view.players.find((x) => x.name === name);
  return (
    <span className="face" style={{ width: size, height: size, fontSize: size * 0.46, background: p?.colour ?? '#555', boxShadow: ring ? `0 0 0 ${Math.max(2, Math.round(size / 18))}px ${ring}` : undefined }} aria-hidden="true">
      {p?.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/photo/${p.photo}`} alt="" />
      ) : (
        name[0]
      )}
    </span>
  );
}

export function Toast({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return <div className="toast" role="status">{msg}</div>;
}

export const PhoneIcon = ({ size = 20, color = 'currentColor' }: { size?: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
  </svg>
);
export const MicIcon = ({ size = 18, color = 'currentColor' }: { size?: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="2" width="6" height="12" rx="3" />
    <path d="M5 10a7 7 0 0 0 14 0M12 17v5" />
  </svg>
);
export const GlassIcon = ({ size = 22, color = 'currentColor' }: { size?: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 3h12l-1.5 17a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1z" />
    <path d="M6.5 8h11" />
  </svg>
);

/** Full-screen "DRINK!" on the phone of whoever has to drink. Tap to acknowledge (remembered per device). */
export function DrinkFlash({ view }: { view: View }) {
  const [acked, setAcked] = useState<string[]>([]);
  useEffect(() => {
    try { setAcked(JSON.parse(localStorage.getItem('uq_acked') ?? '[]')); } catch {}
  }, []);
  const mine = view.drinks.find((d) => d.name === view.me && !acked.includes(d.key));
  if (!mine) return null;
  const ack = () => {
    const next = [...acked, mine.key].slice(-200);
    setAcked(next);
    try { localStorage.setItem('uq_acked', JSON.stringify(next)); } catch {}
  };
  const unit = drinkUnit(mine.level, mine.amount);
  return (
    <button className="drink-flash" type="button" onClick={ack} style={mine.give ? { background: 'var(--green)' } : undefined}>
      <GlassIcon size={64} color="#fff" />
      <span className="display" style={{ fontSize: 64, lineHeight: 1 }}>{mine.give ? 'Hand out!' : 'Drink!'}</span>
      <span style={{ fontSize: 34, fontWeight: 800 }}>{mine.amount} {unit}</span>
      <span style={{ fontSize: 18, opacity: 0.9 }}>{mine.reason}</span>
      <span className="mono" style={{ fontSize: 13, opacity: 0.8, marginTop: 20 }}>TAP WHEN DONE</span>
    </button>
  );
}

export function DrinkBadge({ level }: { level: View['drink'] }) {
  if (level === 'off') return null;
  return (
    <span className="chip" style={{ background: 'var(--red)', color: '#fff', fontWeight: 800, height: 30, fontSize: 13 }}>
      <GlassIcon size={16} color="#fff" /> {level === 'sips' ? 'Sips on' : 'Shots on'}
    </span>
  );
}
