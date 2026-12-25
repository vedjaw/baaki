import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { User } from '../agent/service.ts';

/** A small signed token for the demo. In production the user would come from the Razorpay dashboard sign-in. */
const Body = z.object({ name: z.string(), role: z.enum(['owner', 'accounts', 'viewer']), exp: z.number() });
const mac = (text: string, secret: string) => createHmac('sha256', secret).update(text).digest('base64url');

export function signSession(user: User, secret: string, hours = 8): string {
  const body = Buffer.from(JSON.stringify({ ...user, exp: Date.now() + hours * 3_600_000 })).toString('base64url');
  return `${body}.${mac(body, secret)}`;
}

export function readSession(token: string | undefined, secret: string): User | null {
  const [body, sig] = (token ?? '').split('.');
  if (!body || !sig) return null;
  const want = Buffer.from(mac(body, secret));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const u = Body.parse(JSON.parse(Buffer.from(body, 'base64url').toString()));
    return u.exp > Date.now() ? { name: u.name, role: u.role } : null;
  } catch { return null; }
}
