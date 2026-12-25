import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { PaymentEvent } from '../agent/service.ts';
import type { Instant } from '../core/dates.ts';

/**
 * Turns Razorpay webhooks into the one event this agent understands. Shapes follow the public documentation:
 * payment_link.paid [9], virtual_account.credited [11] and signature validation [12]. No live account was used.
 */

/** Razorpay signs the raw body with HMAC-SHA256. The comparison takes the same time for any wrong value. */
export function signatureIsValid(rawBody: string, signature: string | undefined, secret: string): boolean {
  if (!signature) return false;
  const want = Buffer.from(createHmac('sha256', secret).update(rawBody).digest('hex'));
  const got = Buffer.from(signature);
  return want.length === got.length && timingSafeEqual(want, got);
}

const Payment = z.object({ entity: z.object({ id: z.string(), amount: z.number().int().positive(), created_at: z.number().int() }) });
/** Set by this agent when it creates a link or a virtual account, so a credit can be matched to its invoices. */
const Notes = z.object({ client_id: z.string(), invoices: z.string() });

const LinkPaid = z.object({
  event: z.literal('payment_link.paid'),
  payload: z.object({ payment: Payment, payment_link: z.object({ entity: z.object({ id: z.string(), reference_id: z.string(), notes: Notes }) }) }),
});
const AccountCredited = z.object({
  event: z.literal('virtual_account.credited'),
  payload: z.object({
    payment: Payment,
    virtual_account: z.object({ entity: z.object({ id: z.string(), notes: Notes }) }),
    bank_transfer: z.object({ entity: z.object({ bank_reference: z.string() }) }),
  }),
});

export type Mapped = { kind: 'payment'; event: PaymentEvent } | { kind: 'ignored' } | { kind: 'invalid'; why: string };

export function mapEvent(body: unknown, eventId: string): Mapped {
  const name = z.object({ event: z.string() }).safeParse(body);
  if (!name.success) return { kind: 'invalid', why: 'No event name' };
  if (name.data.event !== 'payment_link.paid' && name.data.event !== 'virtual_account.credited') return { kind: 'ignored' };

  const link = LinkPaid.safeParse(body);
  const bank = link.success ? null : AccountCredited.safeParse(body);
  const p = link.success ? link.data.payload : bank?.success ? bank.data.payload : null;
  if (!p) return { kind: 'invalid', why: 'The payload does not have the documented shape' };

  const notes = 'payment_link' in p ? p.payment_link.entity.notes : p.virtual_account.entity.notes;
  return {
    kind: 'payment',
    event: {
      eventId,
      credit: {
        id: p.payment.entity.id, amount: p.payment.entity.amount, receivedAt: inIndia(p.payment.entity.created_at),
        clientId: notes.client_id, invoiceNumbers: notes.invoices.split(',').map((s) => s.trim()),
        ...('payment_link' in p ? { reference: p.payment_link.entity.id, linkReference: p.payment_link.entity.reference_id } : { reference: p.bank_transfer.entity.bank_reference }),
      },
    },
  };
}

const inIndia = (unix: number): Instant => new Date((unix + 19_800) * 1000).toISOString().slice(0, 19) + '+05:30';
