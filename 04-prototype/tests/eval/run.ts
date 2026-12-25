import { CASES } from './cases.ts';
import { REPLIES_DEV, REPLIES_TEST, REPLY_DAY, type ReplyCase } from './cases-replies.ts';
import { ALONE_PROMPT, aloneInput, AloneSchema, ReaderFrom, runAgent } from './arms.ts';
import { Answers, pool } from './store.ts';
import { report } from './report.ts';
import { EVIDENCE_PROMPT, EvidenceSchema, MESSAGE_PROMPT, MessageSchema, REPLY_PROMPT, ReplySchema, type EvidenceOutput } from '../../source-code/src/agent/jobs.ts';
import { factsForModel } from '../../source-code/src/agent/facts.ts';
import type { Message } from '../../source-code/src/core/drafts.ts';

/**
 * npm run eval                                Scores the saved answers. Calls no model.
 * npm run eval -- ask hybrid test 5           Asks the model for any missing answers, five at a time.
 * Arms that call the model: hybrid, alone, replies, messages.
 */
const [mode = 'score', arm = 'hybrid', set = 'test', jobs = '5'] = process.argv.slice(2);
if (set !== 'dev' && set !== 'test' && set !== 'fresh') throw new Error('The set is dev, test or fresh');
export const replyInput = (r: ReplyCase) => ({ client: 'Aster Foods Pvt Ltd', asked_for: '₹36,000', about: 'the balance on invoice KS/26-27/0142', reply_date: `Wednesday, ${REPLY_DAY}`, reply: r.text });

if (mode === 'ask') {
  const start = Date.now();
  let answers: Answers;
  if (arm === 'hybrid') {
    answers = new Answers(`${set}-hybrid`, EVIDENCE_PROMPT, EvidenceSchema, true);
    await pool(CASES[set].filter((c) => c.seed.documents.length > 0), Number(jobs), (c) => runAgent(c, new ReaderFrom((i) => answers.get(c.id, i))).catch(() => undefined));
  } else if (arm === 'alone') {
    answers = new Answers(`${set}-alone`, ALONE_PROMPT, AloneSchema, true);
    await pool(CASES[set], Number(jobs), (c) => answers.get(c.id, aloneInput(c)).catch(() => undefined));
  } else if (arm === 'replies') {
    answers = new Answers(`${set}-replies`, REPLY_PROMPT, ReplySchema, true);
    await pool((set === 'dev' ? REPLIES_DEV : REPLIES_TEST).map((r, i) => [r, i] as const), Number(jobs), ([r, i]) => answers.get(`${set}-r${i + 1}`, replyInput(r)).catch(() => undefined));
  } else if (arm === 'messages') {
    // Every fourth case that leads to a message, so that all kinds of case are covered.
    const evidence = new Answers(`${set}-hybrid`, EVIDENCE_PROMPT, EvidenceSchema, false);
    answers = new Answers(`${set}-messages`, MESSAGE_PROMPT, MessageSchema, true);
    const some = CASES[set].filter((c) => c.truth.step === 'ask_for_money' || c.truth.step === 'ask_question').filter((_, i) => i % 3 === 0);
    await pool(some, Number(jobs), (c) => runAgent(c, new ReaderFrom((i) => evidence.get<EvidenceOutput>(c.id, i), (f) => answers.get<Message>(c.id, factsForModel(f)))).catch(() => undefined));
  } else throw new Error(`Unknown arm ${arm}`);
  console.log(`${set} ${arm}: ${answers.asked} new answers, ${answers.failures.length} failed, ${Math.round((Date.now() - start) / 1000)} s`);
} else await report(set);
