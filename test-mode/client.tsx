'use client';
import { useEffect } from 'react';
import type { View } from '@/lib/view';

/** While test mode is on, nudge the bots every 1.5s. The TV and Backstage both call this. */
export function useBotHeartbeat(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => { fetch('/api/bots', { method: 'POST' }).catch(() => {}); }, 1500);
    return () => clearInterval(t);
  }, [active]);
}

/** Corner badge on the TV so a rehearsal never looks like the real thing. */
export function TestBadge({ view }: { view: View }) {
  if (!view.testMode) return null;
  const n = view.bots?.length ?? 0;
  return (
    <div style={{ position: 'absolute', left: 16, bottom: 14, zIndex: 45, display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px', borderRadius: 999, background: 'var(--mint)', color: 'var(--night)', fontWeight: 800, fontSize: 14 }}>
      TEST MODE · {n} {n === 1 ? 'bot' : 'bots'} playing
    </div>
  );
}

export function BackstageTestTag({ view }: { view: View }) {
  return view.testMode ? <b style={{ color: 'var(--mint)' }}> · TEST MODE</b> : null;
}
