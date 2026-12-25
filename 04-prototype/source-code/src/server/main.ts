import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createApp } from './app.ts';
import { DemoHost, type DemoData } from '../demo/commands.ts';
import { RecordedLlm, type RecordingFile } from '../adapters/llm-recorded.ts';
import { ClaudeLlm } from '../adapters/llm-claude.ts';
import { CliLlm } from '../adapters/llm-cli.ts';
import { RulesLlm } from '../adapters/llm-rules.ts';
import { SqliteStore } from '../adapters/store-sqlite.ts';
import type { Llm } from '../agent/ports.ts';

const json = <T>(name: string): T => JSON.parse(readFileSync(new URL(`../../../data/${name}`, import.meta.url), 'utf8')) as T;
const env = process.env;
const demo = env.DEMO !== '0';
const port = Number(env.PORT ?? 8787);

function secret(name: string): string {
  const v = env[name];
  if (v) return v;
  if (!demo) { console.error(`Set ${name}. It is required when DEMO=0.`); process.exit(1); }
  return randomBytes(32).toString('hex');
}

const models: Record<string, () => Llm> = {
  recorded: () => new RecordedLlm(json<RecordingFile>('recorded/demo.json')),
  claude: () => new ClaudeLlm(),
  cli: () => new CliLlm(),
  rules: () => new RulesLlm(),
};
const choice = env.LLM ?? 'recorded';
const make = models[choice];
if (!make) { console.error(`LLM must be one of: ${Object.keys(models).join(', ')}`); process.exit(1); }

const data: DemoData = { seed: json('seed.json'), history: json('history.json'), replies: json<{ replies: DemoData['replies'] }>('demo-replies.json').replies, arrivals: json<{ arrivals: DemoData['arrivals'] }>('arrivals.json').arrivals };
const host = await new DemoHost(data, make(), () => new SqliteStore(env.DB ?? ':memory:'), 1).start();
const app = createApp({ host, webhookSecret: secret('RAZORPAY_WEBHOOK_SECRET'), sessionSecret: secret('SESSION_SECRET'), demo });

const web = fileURLToPath(new URL('../../../dist/web/', import.meta.url));
if (existsSync(web)) app.use('*', serveStatic({ root: web, rewriteRequestPath: (p) => (p === '/' ? '/index.html' : p) }));

serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }, () => {
  console.log(`Baaki is running at http://localhost:${port}`);
  console.log(`Model: ${choice}. Data: synthetic. Razorpay, email and accounting are mocks.`);
  if (!existsSync(web)) console.log('The screens are not built yet. Run: npm run build');
});
