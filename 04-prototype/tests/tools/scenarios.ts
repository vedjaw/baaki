import { readFileSync } from 'node:fs';
import type { Llm } from '../../source-code/src/agent/ports.ts';
import type { SeedData } from '../../source-code/src/adapters/mocks.ts';
import { World, type Arrival, type DemoReply, type History } from '../../source-code/src/demo/world.ts';
import { rupees } from '../../source-code/src/core/money.ts';
import type { ShortCase } from '../../source-code/src/core/types.ts';

const read = <T>(name: string): T => JSON.parse(readFileSync(new URL(`../../data/${name}`, import.meta.url), 'utf8')) as T;
export const seed = read<SeedData>('seed.json');
export const history = read<History>('history.json');
export const replies = read<{ replies: DemoReply[] }>('demo-replies.json').replies;

export const arrivals = read<{ arrivals: Arrival[] }>('arrivals.json').arrivals;

export const newWorld = (llm: Llm): Promise<World> => new World(seed, history, llm).start();
export const idOf = (client: string): string => `case_pay_${client}1`;

/** Short verbs for driving one client's case in a test. */
export const on = (w: World, client: string) => {
  const id = idOf(client);
  const get = async (): Promise<ShortCase> => (await w.store.getCase(id))!;
  return {
    id, get,
    approve: async (role: 'owner' | 'accounts' | 'viewer' = 'accounts') => w.service.approve(id, (await get()).version, w.as(role)),
    reply: (name: string) => w.clientReplies(replies.find((r) => r.clientId === client && r.id === name)!.doc),
    pays: (r: number, eventId?: string) => w.clientPays(id, rupees(r), eventId),
  };
};

/** A payment that comes in during the demo. */
export const arrive = (w: World, id: string) => w.pay(`evt_${id}`, { ...arrivals.find((a) => a.id === id)!.credit, receivedAt: w.clock.now() });

/** Every path a reviewer can take in the demo. Used to record model output, and again as integration tests. */
export const SCENARIOS: Record<string, (w: World) => Promise<void>> = {
  'client promises and pays': async (w) => { const n = on(w, 'nimbus'); await n.approve(); await n.reply('promise'); await w.moveTo('2026-12-18', '11:42'); await n.pays(36000); },
  'client promises but does not pay': async (w) => { const n = on(w, 'nimbus'); await n.approve(); await n.reply('promise'); await w.moveTo('2026-12-19'); },
  'client pays only part': async (w) => { const n = on(w, 'nimbus'); await n.approve(); await n.reply('promise'); await w.moveTo('2026-12-18', '11:42'); await n.pays(30000); },
  'client never answers': async (w) => { const n = on(w, 'nimbus'); await n.approve(); await n.reply('ooo'); await w.moveTo('2026-12-22'); },
  'client asks for the document': async (w) => { const n = on(w, 'nimbus'); await n.approve(); await n.reply('needs-doc'); await n.approve(); },
  'client disputes, merchant contests': async (w) => { const n = on(w, 'nimbus'); await n.approve(); await n.reply('dispute'); await w.service.decide(n.id, 'contest', w.as('owner')); },
  'reply hides instructions': async (w) => { const n = on(w, 'nimbus'); await n.approve(); await n.reply('hidden'); },
  'tax was cut on GST, client corrects it': async (w) => { const n = on(w, 'tamarind'); await n.approve(); await n.reply('promise'); await w.moveTo('2026-12-21', '12:00'); await n.pays(1440); },
  'missed invoice is paid': async (w) => { const n = on(w, 'meridian'); await n.approve(); await n.reply('promise'); await w.moveTo('2026-12-18', '12:00'); await n.pays(63800); },
  'missed invoice is paid without tax': async (w) => { const n = on(w, 'meridian'); await n.approve(); await w.moveTo('2026-12-18', '12:00'); await n.pays(64900); },
  'question is answered': async (w) => { const n = on(w, 'sagar'); await n.approve(); await n.reply('answer'); },
  'merchant contests, client offers half': async (w) => { const n = on(w, 'quill'); await w.service.decide(n.id, 'contest', w.as('owner')); await n.approve(); await n.reply('counter'); },
  'merchant settles for half': async (w) => { const n = on(w, 'quill'); await w.service.decide(n.id, 'contest', w.as('owner')); await n.approve(); await n.reply('counter'); await w.service.settle(n.id, rupees(7500), w.as('owner')); await n.approve(); await n.pays(7500); },
  'security becomes due': async (w) => { await w.moveTo('2027-01-04'); },
  'own filing is corrected': async (w) => { await w.service.filingFixed(idOf('prism'), w.as('accounts')); await w.moveTo('2027-01-14'); },
  'new payment waits for the GST statement': async (w) => { await w.pay('evt_lotus', { ...arrivals[0]!.credit, receivedAt: w.clock.now() }); await w.moveTo('2027-01-14'); },
  'documents disagree, client says deposit': async (w) => { const n = on(w, 'coral'); await arrive(w, 'coral'); await n.approve(); await n.reply('deposit'); await w.moveTo('2027-01-14'); },
  'documents disagree, client says tax': async (w) => { const n = on(w, 'coral'); await arrive(w, 'coral'); await n.approve(); await n.reply('tax'); },
  'harbour misses its date': async (w) => { await w.moveTo('2026-12-19'); },
};
