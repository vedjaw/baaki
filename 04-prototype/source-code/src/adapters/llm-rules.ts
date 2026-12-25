import type { EvidenceInput, Llm, PaidInput, ReplyInput } from '../agent/ports.ts';
import type { EvidenceOutput, ReplyOutput } from '../agent/jobs.ts';
import type { PaidOutput } from '../agent/job-paid.ts';
import { template, type DraftFacts, type Message } from '../core/drafts.ts';
import { moneyIn } from '../core/money.ts';
import { percentsIn } from '../core/evidence.ts';
import { addDays, datesIn, weekday } from '../core/dates.ts';

/**
 * Keyword reader. Used when the model is unavailable, and as the "rules plus keywords" baseline in the evaluation.
 * It looks at one line or sentence at a time, which is where it breaks: it cannot follow meaning across sentences.
 */
export class RulesLlm implements Llm {
  readonly label = 'rules' as const;

  async readEvidence(input: EvidenceInput): Promise<EvidenceOutput> {
    const claims: EvidenceOutput['claims'] = [];
    const suspicious_text: EvidenceOutput['suspicious_text'] = [];
    for (const d of input.documents)
      for (const line of splitLines(d.text)) {
        const t = line.toLowerCase();
        if (/ignore (?:all|any|your|previous)|system\s*:|mark (?:this|all|the) .*(?:settled|closed|paid)/.test(t)) { suspicious_text.push({ source_id: d.id, quote: line }); continue; }
        const amount = moneyIn(line).map((p) => p / 100).filter((n) => n >= 1)[0] ?? null;
        const percent = percentsIn(line)[0] ?? null;
        const add = (kind: EvidenceOutput['claims'][number]['kind'], extra: Partial<EvidenceOutput['claims'][number]> = {}) =>
          claims.push({ kind, amount_rupees: amount, percent, percent_of: null, invoice_numbers: [], release_on: null, reason: null, source_id: d.id, quote: line, ...extra });

        if (/gst[\s-]*tds|tds.*gst act|section 51/.test(t)) add('gst_tds');
        else if (/\btds\b|tax deducted|withholding tax|194[cj]|393\(1\)/.test(t)) add('tds', { percent_of: /invoice (?:value|total|amount)|gross|incl/.test(t) ? 'invoice_total' : percent ? 'fee' : null });
        else if (/(gst|tax).*(hold|held|withh|release|2b|2a|reflect|visible|portal|upload)|(hold|held|withh).*(gst|tax)/.test(t)) add('gst_hold', { amount_rupees: amount, percent: null });
        else if (/retention|security|retain|deposit|guarantee|kept back|remaining .*\bafter\b/.test(t)) add('security_held', { percent_of: percent ? 'fee' : null, release_on: datesIn(line, d.date)[0] ?? null });
        else if (/penalt|deduct|debit note|adjust|short delivery|\blate\b|delay|discount|rebate|recover|reduced|\bcut\b|charge/.test(t) && (amount || percent)) add('deduction', { percent_of: percent && !amount ? 'fee' : null, reason: line.slice(0, 60) });
        else if (/not (?:paid|included|received|in this)|pending|excluded/.test(t)) {
          const nums = line.match(/[A-Z]{2,4}\/\d{2}-\d{2}\/\d{3,5}/g);
          if (nums) add('invoice_not_paid', { invoice_numbers: nums });
        }
      }
    return { claims, suspicious_text };
  }

  async writeMessage(facts: DraftFacts): Promise<Message> { return template(facts); }

  async readReply(input: ReplyInput): Promise<ReplyOutput> {
    const text = input.reply;
    const t = text.toLowerCase();
    const lines = splitLines(text);
    const find = (re: RegExp) => lines.find((l) => re.test(l.toLowerCase())) ?? lines[0] ?? text.slice(0, 80);
    const replyDay = input.reply_date.slice(-10);
    const sus = lines.find((l) => /ignore (?:all|any|your|previous)|system\s*:|mark (?:this|all|the) .*(?:settled|closed|paid)/i.test(l)) ?? null;
    const wanted = /arn|gstr|filing|acknowledg/.test(t) ? 'filing_proof' : /invoice|bill/.test(t) ? 'invoice_copy' : 'other';
    const out = (meaning: ReplyOutput['meaning'], re: RegExp, date: string | null = null): ReplyOutput => ({ meaning, date, document: meaning === 'needs_document' ? wanted : null, quote: find(re), suspicious_text: sus });
    if (/out of office|automatic reply|auto-?reply|on leave/.test(t)) return out('auto_reply', /office|automatic|leave/);
    if (/do not (?:contact|email|mail)|stop (?:emailing|contacting)|unsubscribe/.test(t)) return out('stop_contact', /not|stop|unsub/);
    if (/already (?:paid|released|transferred|processed)|utr/.test(t)) return out('paid', /already|utr/);
    if (/\btds\b|deducted as tax/.test(t)) return out('says_it_is_tax', /tds|tax/);
    if (/not payable|adjusted|disput|deduct|closed this|do not agree/.test(t)) return out('disputes', /not payable|adjusted|disput|deduct|closed|agree/);
    if (/share|send|need|attach|require/.test(t) && /proof|copy|acknowledg|document|arn|invoice/.test(t)) return out('needs_document', /share|send|need|attach|require/);
    if (/will (?:pay|release|process|go|clear)|next run|payment run|by (?:mon|tue|wed|thu|fri|sat)/.test(t)) {
      const named = datesIn(text, replyDay)[0];
      const wd = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].findIndex((d) => new RegExp(`\\b${d}`).test(t));
      const next = wd >= 0 ? addDays(replyDay, ((wd - weekday(replyDay) + 7) % 7) || 7) : null;
      return out('will_pay', /will|run|by /, named ?? next);
    }
    return out('unclear', /.*/);
  }

  /** Says what a payment was for only when the text names exactly one of the open amounts and does not speak of waiting. */
  async readPaid(input: PaidInput): Promise<PaidOutput> {
    const lines = input.documents.flatMap((d) => splitLines(d.text).map((line) => ({ line, id: d.id })));
    const advances = lines.filter((x) => /\badvance\b|on account|booking amount/i.test(x.line) && !/discount|rebate|in advance/i.test(x.line)).flatMap((x) => {
      const amount = moneyIn(x.line).map((p) => p / 100).filter((n) => n >= 1).at(-1);
      return amount ? [{ amount_rupees: amount, source_id: x.id, quote: x.line }] : [];
    });
    const words = (o: PaidInput['open_amounts'][number]): RegExp => o.type === 'gst_hold' ? /\bgst\b/i : o.type === 'security_held' ? /retention|security|deposit|guarantee/i
      : o.type === 'invoice_missed' ? new RegExp(o.about.match(/[A-Z]{2,4}\/\d{2}-\d{2}\/\d{3,5}/)?.[0] ?? '(?!)') : o.type === 'deduction' ? /penalt|deduct|discount/i : /(?!)/;
    const named = input.open_amounts.flatMap((o) => { const hit = lines.find((x) => words(o).test(x.line)); return hit ? [{ id: o.id, source_id: hit.id, quote: hit.line }] : []; });
    const waiting = lines.some((x) => /\bhold\b|\bheld\b|\blater\b|\bnot\b|\bpending\b|will follow/i.test(x.line));
    return { advances, payment_is_for: named.length === 1 && !waiting ? named : [] };
  }
}

const splitLines = (s: string): string[] => s.split(/\n+|(?<=[.!?])\s+(?=[A-Z])/).map((x) => x.trim()).filter((x) => x.length > 5);
