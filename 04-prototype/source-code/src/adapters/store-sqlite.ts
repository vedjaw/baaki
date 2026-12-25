import { DatabaseSync } from 'node:sqlite';
import type { Store } from '../agent/ports.ts';
import type { Habit, ShortCase, StandingRule } from '../core/types.ts';
import { DEFAULT_CONTROLS, type Controls } from '../core/policy.ts';
import type { LogEntry } from '../core/audit.ts';

/** SQLite version of the same store. The log is append-only in the database itself, not just in this code. */
export class SqliteStore implements Store {
  private db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS cases (id TEXT PRIMARY KEY, body TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS done (key TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, body TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS contacts (client TEXT PRIMARY KEY, at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS log (seq INTEGER PRIMARY KEY, body TEXT NOT NULL);
      CREATE TRIGGER IF NOT EXISTS log_no_update BEFORE UPDATE ON log BEGIN SELECT RAISE(ABORT, 'The log is append-only'); END;
      CREATE TRIGGER IF NOT EXISTS log_no_delete BEFORE DELETE ON log BEGIN SELECT RAISE(ABORT, 'The log is append-only'); END;
    `);
  }
  close() { this.db.close(); }

  private setting<T>(name: string, fallback: T): T {
    const r = this.db.prepare('SELECT body FROM settings WHERE name = ?').get(name) as { body: string } | undefined;
    return r ? (JSON.parse(r.body) as T) : structuredClone(fallback);
  }
  private putSetting(name: string, v: unknown) { this.db.prepare('INSERT INTO settings VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET body = excluded.body').run(name, JSON.stringify(v)); }

  async getCase(id: string) { const r = this.db.prepare('SELECT body FROM cases WHERE id = ?').get(id) as { body: string } | undefined; return r ? (JSON.parse(r.body) as ShortCase) : null; }
  async putCase(c: ShortCase) { this.db.prepare('INSERT INTO cases VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET body = excluded.body').run(c.id, JSON.stringify(c)); }
  async listCases() { return (this.db.prepare('SELECT body FROM cases ORDER BY rowid').all() as { body: string }[]).map((r) => JSON.parse(r.body) as ShortCase); }
  async isDone(key: string) { return this.db.prepare('SELECT 1 FROM done WHERE key = ?').get(key) !== undefined; }
  async markDone(key: string) { this.db.prepare('INSERT INTO done VALUES (?) ON CONFLICT DO NOTHING').run(key); }
  async getHabits() { return this.setting<Habit[]>('habits', []); }
  async putHabits(h: Habit[]) { this.putSetting('habits', h); }
  async getRules() { return this.setting<StandingRule[]>('rules', []); }
  async putRules(r: StandingRule[]) { this.putSetting('rules', r); }
  async getControls() { return this.setting<Controls>('controls', DEFAULT_CONTROLS); }
  async putControls(c: Controls) { this.putSetting('controls', c); }
  async lastContact(id: string) { return (this.db.prepare('SELECT at FROM contacts WHERE client = ?').get(id) as { at: string } | undefined)?.at ?? null; }
  async setLastContact(id: string, at: string) { this.db.prepare('INSERT INTO contacts VALUES (?, ?) ON CONFLICT(client) DO UPDATE SET at = excluded.at').run(id, at); }
  async appendLog(make: (last: LogEntry | null) => LogEntry) {
    const last = this.db.prepare('SELECT body FROM log ORDER BY seq DESC LIMIT 1').get() as { body: string } | undefined;
    const e = make(last ? (JSON.parse(last.body) as LogEntry) : null);
    this.db.prepare('INSERT INTO log VALUES (?, ?)').run(e.seq, JSON.stringify(e));
    return e;
  }
  async log() { return (this.db.prepare('SELECT body FROM log ORDER BY seq').all() as { body: string }[]).map((r) => JSON.parse(r.body) as LogEntry); }
}
