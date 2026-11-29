'use client';
import { CREW, GROOM } from '@/lib/types';
import { PARTY } from '@/party.config';
import { useEffect, useState } from 'react';
import { post, useActions, useGame } from '@/lib/client';
import type { View } from '@/lib/view';
import { Avatar, Toast } from '@/components/ui';
import { ScoresPanel, ShowPanel } from '@/components/backstage/show';
import { QuestionsPanel } from '@/components/backstage/questions';
import { TestPanel } from '@/test-mode/panel'; // TEST-MODE
import { BackstageTestTag, useBotHeartbeat } from '@/test-mode/client'; // TEST-MODE

type Tab = 'show' | 'questions' | 'scores' | 'crew' | 'mine'
  | 'test' // TEST-MODE
  ;
const LABEL: Record<string, string> = {
  show: 'Show', questions: 'Questions', scores: 'Scores', crew: 'Crew', mine: 'My answers',
  test: 'Test', // TEST-MODE
};
const ROLE_LINE: Record<string, string> = { host: 'Runs the show · rounds I & II', r3: 'Owns round III (KBC)', r4: 'Owns round IV (photos)', groom: 'The groom · answer sheet' };

function CrewLinks({ view, toast }: { view: View; toast: (m: string) => void }) {
  const [links, setLinks] = useState<{ name: string; role: string; url: string }[]>([]);
  useEffect(() => { fetch('/api/crew').then((r) => r.json()).then((j) => setLinks(j.links ?? [])); }, []);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <p className="muted" style={{ fontSize: 15 }}>Send each person their own link. One tap on their phone logs them in as themselves with Backstage unlocked. No passwords. Don&apos;t forward someone else&apos;s link.</p>
      {links.map((l) => {
        const msg = `Hey ${l.name}! Your Backstage link for ${GROOM}'s Last Quiz (keep it to yourself): ${l.url}`;
        return (
          <div key={l.name} className="section" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar view={view} name={l.name} size={46} />
            <div style={{ flexGrow: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: 18 }}>{l.name}</div>
              <div className="muted" style={{ fontSize: 13 }}>{ROLE_LINE[l.role]}</div>
            </div>
            <button className="btn btn-dark btn-sm" style={{ width: 'auto' }} onClick={async () => { await navigator.clipboard.writeText(l.url); toast(`${l.name}'s link copied`); }}>Copy</button>
            <a className="btn btn-sm" style={{ width: 'auto', background: '#25D366', color: '#05361a', textDecoration: 'none', boxShadow: 'none' }} href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer">WhatsApp</a>
          </div>
        );
      })}
    </div>
  );
}

/** the groom’s corner: his answers stay live, but he can fix a typo in a locked list. */
function MyAnswers({ view, act, busy }: { view: View; act: (t: string, p?: Record<string, unknown>) => Promise<boolean>; busy: boolean }) {
  const list = view.r1?.groomList ?? null;
  const [draft, setDraft] = useState<string[]>(list ?? []);
  useEffect(() => { setDraft(list ?? []); }, [list?.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="section"><p style={{ fontSize: 16, lineHeight: 1.45 }}>You answer live on your phone in rounds I and II, so there&apos;s nothing to prepare. Rounds III and IV are about you, so you&apos;ll never see those questions here.</p></div>
      {list && view.stage === 'question' ? (
        <div className="section">
          <span style={{ fontWeight: 800 }}>Fix a typo in your current top 6</span>
          <span className="muted" style={{ fontSize: 13 }}>{view.r1!.prompt}</span>
          {draft.map((v, i) => (
            <input key={i} className="field" style={{ height: 48, fontSize: 17 }} value={v} maxLength={40} onChange={(e) => setDraft((d) => d.map((x, j) => (j === i ? e.target.value : x)))} aria-label={`Answer ${i + 1}`} />
          ))}
          <button className="btn btn-gold btn-sm" disabled={busy || draft.join('|') === list.join('|')} onClick={() => act('g1Edit', { answers: draft })}>Save wording</button>
        </div>
      ) : (
        <div className="section muted" style={{ fontSize: 15 }}>When a Top 6 prompt is live and you&apos;ve locked your list, you can fix its wording here.</div>
      )}
    </div>
  );
}

export default function Backstage() {
  const { view, refresh } = useGame('host');
  const { act, toast, setToast, busy } = useActions(refresh);
  const [pw, setPw] = useState('');
  const [tab, setTab] = useState<Tab | null>(null);
  useBotHeartbeat(!!view?.testMode && !!view?.isAdmin); // TEST-MODE

  if (!view) return <main className="page"><span className="display pulse" style={{ fontSize: 32 }}>Loading…</span></main>;

  const isSuper = view.isAdmin && !view.crew;
  if (!view.crew && !view.isAdmin)
    return (
      <main className="page" style={{ maxWidth: 440, paddingTop: 70 }}>
        <h1 className="display shadow-coral" style={{ fontSize: 50, lineHeight: 1 }}>Backstage</h1>
        <p className="muted" style={{ fontSize: 16 }}>For {Object.keys(CREW).join(', ').replace(/, ([^,]*)$/, ' and $1')}. Open the personal link {PARTY.host} sent you, or use the admin password on the laptop.</p>
        <form className="section" onSubmit={async (e) => { e.preventDefault(); try { await post('/api/login', { kind: 'admin', password: pw }); await refresh(); } catch (err) { setToast((err as Error).message); } }}>
          <label htmlFor="pw" style={{ fontWeight: 700 }}>Admin password</label>
          <input id="pw" className="field" type="password" value={pw} onChange={(e) => setPw(e.target.value)} />
          <button className="btn btn-coral">Open Backstage</button>
        </form>
        <Toast msg={toast} />
      </main>
    );

  const tabs: Tab[] = view.crew === GROOM ? ['mine'] : isSuper || view.crew === PARTY.host ? ['show', 'questions', 'scores', 'crew'] : ['show', 'questions'];
  if (view.isAdmin) tabs.push('test'); // TEST-MODE
  const active = tab && tabs.includes(tab) ? tab : tabs[0];

  return (
    <main className="page" style={{ maxWidth: 560, gap: 16, paddingTop: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {view.crew ? <Avatar view={view} name={view.crew} size={44} ring="var(--marigold)" /> : null}
        <div style={{ flexGrow: 1 }}>
          <div className="display" style={{ fontSize: 30, lineHeight: 1 }}>Backstage</div>
          <div className="muted" style={{ fontSize: 13 }}>
            {view.crew ? `${view.crew} · only you see this` : 'Laptop admin · sees everything'}
            <BackstageTestTag view={view} /> {/* TEST-MODE */}
          </div>
        </div>
        <a href={view.crew ? '/play' : '/tv'} className="btn btn-dark btn-sm" style={{ width: 'auto', textDecoration: 'none' }}>{view.crew ? '← Game' : 'TV ↗'}</a>
      </div>
      {tabs.length > 1 && (
        <div className="segmented" role="tablist" style={{ position: 'sticky', top: 8, zIndex: 10 }}>
          {tabs.map((t) => <button key={t} role="tab" aria-selected={active === t} aria-pressed={active === t} onClick={() => setTab(t)} style={{ fontSize: 14 }}>{LABEL[t]}</button>)}
        </div>
      )}
      <div key={active} className="screen-in">
        {active === 'show' && <ShowPanel view={view} act={act} busy={busy} />}
        {active === 'questions' && <QuestionsPanel toast={setToast} />}
        {active === 'scores' && <ScoresPanel view={view} act={act} canReset={isSuper || view.crew === PARTY.host} />}
        {active === 'crew' && <CrewLinks view={view} toast={setToast} />}
        {active === 'mine' && <MyAnswers view={view} act={act} busy={busy} />}
        {active === 'test' && <TestPanel view={view} act={act} busy={busy} />} {/* TEST-MODE */}
      </div>
      <Toast msg={toast} />
    </main>
  );
}
