import type { Store } from '../agent/ports.ts';
import type { Habit, ShortCase, StandingRule } from '../core/types.ts';
import { DEFAULT_CONTROLS, type Controls } from '../core/policy.ts';
import type { LogEntry } from '../core/audit.ts';

/** Keeps everything in memory. Copies on the way in and out, so it behaves like a real database. */
export class MemoryStore implements Store {
  private cases = new Map<string, ShortCase>();
  private done = new Set<string>();
  private habits: Habit[] = [];
  private rules: StandingRule[] = [];
  private controls: Controls = structuredClone(DEFAULT_CONTROLS);
  private contacts = new Map<string, string>();
  private entries: LogEntry[] = [];

  async getCase(id: string) { const c = this.cases.get(id); return c ? structuredClone(c) : null; }
  async putCase(c: ShortCase) { this.cases.set(c.id, structuredClone(c)); }
  async listCases() { return [...this.cases.values()].map((c) => structuredClone(c)); }
  async isDone(key: string) { return this.done.has(key); }
  async markDone(key: string) { this.done.add(key); }
  async getHabits() { return structuredClone(this.habits); }
  async putHabits(h: Habit[]) { this.habits = structuredClone(h); }
  async getRules() { return structuredClone(this.rules); }
  async putRules(r: StandingRule[]) { this.rules = structuredClone(r); }
  async getControls() { return structuredClone(this.controls); }
  async putControls(c: Controls) { this.controls = structuredClone(c); }
  async lastContact(id: string) { return this.contacts.get(id) ?? null; }
  async setLastContact(id: string, at: string) { this.contacts.set(id, at); }
  async appendLog(make: (last: LogEntry | null) => LogEntry) { const e = make(this.entries.at(-1) ?? null); this.entries.push(e); return structuredClone(e); }
  async log() { return structuredClone(this.entries); }
}
