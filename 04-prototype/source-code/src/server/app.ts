import { Hono } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { Command, execute } from '../agent/commands.ts';
import { snapshot } from '../agent/snapshot.ts';
import { DemoCommand, type DemoHost } from '../demo/commands.ts';
import { mapEvent, signatureIsValid } from './razorpay-events.ts';
import { readSession, signSession } from './session.ts';
import type { User } from '../agent/service.ts';

export interface AppOptions { host: DemoHost; webhookSecret: string; sessionSecret: string; demo: boolean }

export function createApp({ host, webhookSecret, sessionSecret, demo }: AppOptions) {
  const app = new Hono<{ Variables: { user: User } }>();
  app.use(secureHeaders({ contentSecurityPolicy: { defaultSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:'], fontSrc: ["'self'", 'data:'], frameAncestors: ["'none'"] } }));
  app.use(bodyLimit({ maxSize: 256 * 1024 }));
  app.onError((_e, c) => c.json({ ok: false, message: 'Something went wrong. Nothing was sent.' }, 500));

  // ---------- Razorpay calls this
  app.post('/webhooks/razorpay', async (c) => {
    const raw = await c.req.text(); // The signature covers the exact bytes, so check it before parsing.
    if (!signatureIsValid(raw, c.req.header('x-razorpay-signature'), webhookSecret)) return c.json({ ok: false, message: 'Bad signature' }, 401);
    const eventId = c.req.header('x-razorpay-event-id');
    if (!eventId) return c.json({ ok: false, message: 'No event ID' }, 400);
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return c.json({ ok: false, message: 'Not JSON' }, 400); }
    const m = mapEvent(body, eventId);
    if (m.kind === 'invalid') return c.json({ ok: false, message: m.why }, 422);
    if (m.kind === 'ignored') return c.json({ ok: true, status: 'ignored' });
    const r = await host.world.pay(m.event.eventId, m.event.credit);
    return c.json({ ok: true, status: r.status });
  });

  // ---------- Signing in. Demo only: production would use the Razorpay dashboard session.
  app.post('/api/session', sameSite, async (c) => {
    if (!demo) return c.json({ ok: false, message: 'Not available' }, 404);
    const { name } = await c.req.json<{ name?: string }>().catch(() => ({ name: undefined }));
    const person = host.data.seed.people.find((p) => (name ? p.name === name : p.role === 'accounts'));
    if (!person) return c.json({ ok: false, message: 'Unknown person' }, 400);
    setCookie(c, 'session', signSession({ name: person.name, role: person.role }, sessionSecret), { httpOnly: true, sameSite: 'Strict', path: '/', maxAge: 8 * 3600 });
    return c.json({ ok: true });
  });

  // ---------- Everything below needs a signed session
  app.use('/api/*', async (c, next) => {
    const user = readSession(getCookie(c, 'session'), sessionSecret);
    if (!user) return c.json({ ok: false, message: 'Please sign in' }, 401);
    c.set('user', user);
    return next();
  });
  app.get('/api/state', async (c) => c.json({ ...(await snapshot(host.world.service, c.get('user'))), demo: demo ? host.info() : null }));
  app.post('/api/commands', sameSite, async (c) => {
    const cmd = Command.safeParse(await c.req.json().catch(() => null));
    if (!cmd.success) return c.json({ ok: false, message: 'That request is not valid.' }, 400);
    const r = await execute(host.world.service, cmd.data, c.get('user'));
    return c.json(r, r.ok ? 200 : r.reason === 'forbidden' ? 403 : r.reason === 'not_found' ? 404 : 409);
  });
  app.post('/api/demo', sameSite, async (c) => {
    if (!demo) return c.json({ ok: false, message: 'Not available' }, 404);
    const cmd = DemoCommand.safeParse(await c.req.json().catch(() => null));
    if (!cmd.success) return c.json({ ok: false, message: 'That request is not valid.' }, 400);
    return c.json(await host.run(cmd.data));
  });
  return app;
}

/** Changes are accepted only from this site's own pages. */
async function sameSite(c: import('hono').Context, next: () => Promise<void>) {
  const site = c.req.header('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return c.json({ ok: false, message: 'Not allowed from another site' }, 403);
  if (!c.req.header('content-type')?.startsWith('application/json')) return c.json({ ok: false, message: 'JSON only' }, 415);
  return next();
}
