import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Api, ScreenState } from './api.ts';
import type { CommandResult } from '../agent/commands.ts';
import { Ctx, Button, Icon, Menu, type AppContext, type Work } from './ui.tsx';
import { Cases } from './cases.tsx';
import { Clients, ControlsPage, LogPage } from './pages.tsx';
import { DemoBar } from './demo-bar.tsx';
import { canApprove } from '../core/policy.ts';

const PAGES = [['cases', 'Short payments'], ['clients', 'Client patterns'], ['controls', 'Controls'], ['log', 'Activity log']] as const;
type Page = (typeof PAGES)[number][0];

function useRoute(): { page: Page; id: string | null } {
  const read = () => {
    const [, page, id] = location.hash.split('/');
    return { page: PAGES.some(([p]) => p === page) ? (page as Page) : 'cases', id: id ? decodeURIComponent(id) : null } as const;
  };
  const [r, set] = useState(read);
  useEffect(() => { const f = () => set(read()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return r;
}
const go = (path: string) => { location.hash = `/${path}`; };

export function App({ api }: { api: Api }) {
  const [state, setState] = useState<ScreenState | null>(null);
  const [failed, setFailed] = useState(false);
  const [work, setWork] = useState<Work | null>(null);
  const [toast, setToast] = useState<{ n: number; ok: boolean; text: string } | null>(null);
  const route = useRoute();
  const asked = useRef(0);
  const shown = useRef(0);
  const known = useRef<Set<string> | null>(null);
  /** The case on screen stays on screen when the list is sorted again. */
  const last = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    const n = ++asked.current;
    try {
      const s = await api.state();
      if (n < shown.current) return; // A slower, older answer must not replace a newer one.
      shown.current = n;
      const ids = new Set(s.cases.map((v) => v.case.id));
      const fresh = known.current && ids.size > known.current.size ? [...ids].find((id) => !known.current!.has(id)) : null;
      known.current = ids;
      setState(s);
      setFailed(false);
      if (fresh) go(`cases/${encodeURIComponent(fresh)}`); // A new short payment opens by itself.
    } catch { setFailed(true); }
  }, [api]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), toast.ok ? 5000 : 9000); return () => clearTimeout(t); }, [toast]);

  const run = useCallback(async (what: Work, call: () => Promise<CommandResult>): Promise<CommandResult> => {
    setWork(what);
    const timer = setInterval(() => void refresh(), 200); // Shows the steps in between, such as "reading".
    let r: CommandResult;
    try { r = await call(); } catch { r = { ok: false, message: 'No answer from the server. Check the case before you try again.' }; }
    clearInterval(timer);
    await refresh();
    setWork(null);
    setToast({ n: Date.now(), ok: r.ok, text: r.message });
    return r;
  }, [refresh]);

  const ctx = useMemo<AppContext | null>(() => state && {
    state, work, go,
    act: (cmd, w) => run(w, () => api.command(cmd)),
    play: (cmd, w) => run(w, () => { if (cmd.type === 'reset') known.current = last.current = null; return api.demo(cmd); }),
    signIn: async (name) => { await api.signIn(name); await refresh(); setToast({ n: Date.now(), ok: true, text: `You are now ${name}.` }); },
  }, [state, work, run, api, refresh]);

  if (!ctx || !state) return failed
    ? <main className="fatal" role="alert"><h1>The cases could not be loaded</h1><p>The server did not answer. Your data is safe, and nothing was sent.</p><Button kind="primary" onClick={() => void refresh()}>Try again</Button></main>
    : <main className="boot" aria-busy="true"><p>Loading your short payments</p><div className="bone w60" /><div className="bone" /><div className="bone w40" /></main>;

  const { user, controls, demo } = state;
  const may = canApprove(user.role);
  if (route.page === 'cases') last.current = [route.id, last.current].find((id) => state.cases.some((v) => v.case.id === id)) ?? state.cases[0]?.case.id ?? null;
  return (
    <Ctx value={ctx}>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
      <aside className="notice" aria-label="About this prototype">Concept for an agent in Razorpay Agent Studio. Not affiliated with Razorpay. All data is invented, and no real payment, email or tax record is touched.</aside>
      <header className="top">
        <a className="brand" href="#/cases">Baaki <span lang="hi">बाकी</span></a>
        <nav aria-label="Main">{PAGES.map(([p, name]) => <a key={p} href={`#/${p}`} aria-current={route.page === p ? 'page' : undefined}>{name}</a>)}</nav>
        <div className="who">
          <Button kind="quiet" className="pause" disabled={!may} busy={work?.text === 'pause'} onClick={() => void ctx.act({ type: 'pause', paused: !controls.paused }, { text: 'pause' })}>
            <Icon name={controls.paused ? 'play' : 'pause'} />{controls.paused ? 'Resume Baaki' : 'Pause Baaki'}
          </Button>
          <Menu className="user" label={<><Icon name="person" /><span className="user-name">{user.name}<small>{demo?.people.find((p) => p.name === user.name)?.title ?? user.role}</small></span></>}
            items={(demo?.people ?? []).map((p) => ({ label: p.name, note: ROLE_NOTE[p.role], disabled: p.name === user.name, onPick: () => void ctx.signIn(p.name) }))} />
        </div>
        <div className="toasts" role="status" aria-live="polite">{toast && <p key={toast.n} className={toast.ok ? 'toast' : 'toast bad'}><Icon name={toast.ok ? 'check' : 'alert'} />{toast.text}</p>}</div>
      </header>
      {controls.paused && <p className="banner"><Icon name="pause" /><span><b>Baaki is paused.</b> It still reads new payments, but no message will go out until someone resumes it.</span></p>}
      {failed && <p className="banner bad" role="alert"><Icon name="alert" /><span><b>Connection lost.</b> What you see may be out of date.</span><Button onClick={() => void refresh()}>Reload</Button></p>}
      <main id="main" tabIndex={-1}>
        {route.page === 'cases' && <Cases current={last.current} open={route.id !== null} />}
        {route.page === 'clients' && <Clients />}
        {route.page === 'controls' && <ControlsPage />}
        {route.page === 'log' && <LogPage />}
      </main>
      {demo && <DemoBar demo={demo} caseId={route.page === 'cases' ? last.current : null} />}
    </Ctx>
  );
}

const ROLE_NOTE = { owner: 'Approves, changes limits, lets money go', accounts: 'Approves messages', viewer: 'Can look, cannot act' } as const;
