import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { Command, CommandResult } from '../agent/commands.ts';
import type { DemoCommand } from '../demo/commands.ts';
import type { ScreenState } from './api.ts';
import type { Place } from '../core/standing.ts';

// ---------- Shared state ----------

export interface Work { text: string; caseId?: string | undefined }
export interface AppContext {
  state: ScreenState;
  /** What the app is busy with, if anything. */
  work: Work | null;
  act(cmd: Command, work: Work): Promise<CommandResult>;
  play(cmd: DemoCommand, work: Work): Promise<CommandResult>;
  signIn(name: string): Promise<void>;
  go(path: string): void;
}
export const Ctx = createContext<AppContext | null>(null);
export function useApp(): AppContext {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp needs the app around it');
  return c;
}

// ---------- The four answers. Colour is used for nothing else in the product. ----------

export const PLACES: Record<Place, { name: string; meaning: string }> = {
  tax_credit: { name: 'Tax credit', meaning: 'Claim it. Do not chase it.' },
  yours: { name: 'Yours', meaning: 'The client still owes it.' },
  your_call: { name: 'Your call', meaning: 'Cut on purpose. You decide.' },
  unclear: { name: 'Unclear', meaning: 'No reason found yet.' },
  accepted: { name: 'Let go', meaning: 'You decided not to chase it.' },
  back: { name: 'Came back', meaning: 'It is in your bank.' },
};
export const Swatch = ({ of }: { of: Place }) => <span className={`swatch a-${of}`} aria-hidden="true" />;

// ---------- Icons ----------

const PATHS = {
  check: 'M3.5 8.5 6.5 11.5 12.5 4.5', cross: 'M4 4l8 8M12 4l-8 8', clock: 'M8 4.5V8l2.5 1.5M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z', file: 'M4 2h5l3 3v9H4V2Zm5 0v3h3',
  alert: 'M8 2 14.5 13.5h-13L8 2Zm0 4.5v3.2M8 11.6v.1', back: 'M10 3 5 8l5 5', down: 'M4 6l4 4 4-4', pause: 'M5.5 3v10M10.5 3v10', play: 'M5 3l8 5-8 5V3Z', link: 'M6.5 9.5l3-3M7 4.5l1.2-1.2a2.8 2.8 0 0 1 4 4L11 8.5M9 11.5l-1.2 1.2a2.8 2.8 0 0 1-4-4L5 7.5',
  person: 'M8 8a2.7 2.7 0 1 0 0-5.4A2.7 2.7 0 0 0 8 8Zm-5 5.6c.4-2.4 2.4-3.8 5-3.8s4.6 1.4 5 3.8', lock: 'M4 7h8v6.5H4V7Zm1.7 0V5a2.3 2.3 0 0 1 4.6 0v2', about: 'M2.5 6.5c1.8-1.8 3.6-1.8 5.5 0s3.7 1.8 5.5 0M2.5 10.5c1.8-1.8 3.6-1.8 5.5 0s3.7 1.8 5.5 0', reply: 'M6.5 4 3 7.5 6.5 11M3.2 7.5H9a4 4 0 0 1 4 4V12',
} as const;
export const Icon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg className="icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d={PATHS[name]} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

/** Keeps an invoice number on one line. */
export const Text = ({ children }: { children: string }) => <>{children.split(/([A-Z]{2,4}\/\d{2}-\d{2}\/\d{3,5})/).map((s, i) => (i % 2 ? <span key={i} className="whole">{s}</span> : s))}</>;

// ---------- Controls ----------

export function Button({ kind = 'plain', busy, children, ...rest }: { kind?: 'primary' | 'plain' | 'quiet' | 'danger'; busy?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...rest} className={`btn ${kind} ${rest.className ?? ''}`} disabled={rest.disabled || busy} aria-busy={busy || undefined}>
      {busy && <span className="spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export interface MenuItem { label: string; onPick(): void; disabled?: boolean; note?: string }
/** A button with a short list. Closes on Escape, on a click outside and after a choice. */
export function Menu({ label, items, up, className = '', disabled }: { label: ReactNode; items: MenuItem[]; up?: boolean; className?: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>('[role=menuitem]:not([disabled])')?.focus();
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', out);
    return () => document.removeEventListener('pointerdown', out);
  }, [open]);
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { setOpen(false); button.current?.focus(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = [...(box.current?.querySelectorAll<HTMLElement>('[role=menuitem]:not([disabled])') ?? [])];
    const i = all.indexOf(document.activeElement as HTMLElement);
    all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length]?.focus();
  };
  return (
    <div className={`menu ${up ? 'up' : ''} ${className}`} ref={box} onKeyDown={open ? keys : undefined}>
      <button type="button" className="btn plain" ref={button} aria-haspopup="menu" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} disabled={disabled || !items.length}>{label}<Icon name="down" /></button>
      {open && (
        <div role="menu" id={id} className="menu-list">
          {items.map((m) => (
            <button type="button" role="menuitem" key={m.label} disabled={m.disabled} onClick={() => { setOpen(false); button.current?.focus(); m.onPick(); }}>
              {m.label}{m.note && <small>{m.note}</small>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Uses the browser's own dialog, which keeps focus inside and returns it afterwards. */
export function Dialog({ title, onClose, children, side }: { title: string; onClose(): void; children: ReactNode; side?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className={side ? 'sheet' : 'dialog'} aria-labelledby={id} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
      <div className="dialog-in">
        <header><h2 id={id}>{title}</h2><button type="button" className="x" aria-label="Close" onClick={() => ref.current?.close()}><Icon name="cross" /></button></header>
        {children}
      </div>
    </dialog>
  );
}

export function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange(v: boolean): void }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" disabled={disabled} onClick={() => onChange(!on)}><span /></button>;
}

/** Width of an element, so that labels are drawn only where they fit. */
export function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    const o = new ResizeObserver(() => setW(el.clientWidth));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return [ref, w];
}
