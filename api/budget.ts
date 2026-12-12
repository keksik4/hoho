import { mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { ClientError } from './contracts.ts';

// USD per million tokens, standard API, short inputs, no prompt cache.
// https://platform.claude.com/docs/en/about-claude/pricing (2026-12-12)
export const rates = {
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'claude-sonnet-5-5': { input: 2, output: 10 },
} as const;
export type Model = keyof typeof rates;
export const outputLimit = 768;

export function selectModel(name: string | undefined, dev = false): Model {
  const selected = name || (dev ? 'claude-haiku-5-5' : 'claude-sonnet-5-5');
  if (selected === 'claude-haiku-5-5' || selected === 'claude-sonnet-5-5') return selected;
  throw new Error('Unsupported CLAUDE_MODEL. Check .env.example.');
}

export type Usage = {
  model: Model;
  effort: 'low' | 'medium';
  inputTokens: number;
  outputTokens: number;
  durationMs: number;
  webSearches?: number;
};

export function estimateUSD(usage: Pick<Usage, 'model' | 'inputTokens' | 'outputTokens' | 'webSearches'>) {
  const { input, output } = rates[usage.model];
  // The provider bills each hosted search separately from the returned tokens.
  return (usage.inputTokens * input + usage.outputTokens * output) / 1_000_000 + (usage.webSearches ?? 0) * 0.01;
}

export type Reserve = (model: Model, kind?: 'search') => (usage: Usage | undefined) => void;

export function openBudget() {
  const limit = Number(process.env.CLAUDE_BUDGET_USD ?? '2');
  mkdirSync('.encore', { recursive: true, mode: 0o700 });
  return new Budget('.encore/usage.sqlite', limit);
}

// A small shared ledger for this project's server and CLI processes, separate from demo resets.
// Reserve conservatively before making a call. No prompts, API keys, wallet IDs or user names.
export class Budget {
  readonly #db: DatabaseSync;
  readonly #limit: number;

  constructor(location: string, limit: number) {
    if (!Number.isFinite(limit) || limit < 0) throw new Error('Invalid CLAUDE_BUDGET_USD.');
    this.#limit = limit;
    this.#db = new DatabaseSync(location);
    this.#db.exec(`
      PRAGMA busy_timeout = 3000;
      CREATE TABLE IF NOT EXISTS costs (
        day TEXT NOT NULL, model TEXT NOT NULL, usd REAL NOT NULL, settled INTEGER NOT NULL
      ) STRICT;
    `);
  }

  summary() {
    const row = this.#db.prepare(`SELECT coalesce(sum(usd),0) AS reservedOrUsed,
      coalesce(sum(usd * settled),0) AS used, sum(settled) AS calls, count(*) AS total
      FROM costs WHERE day=date('now','localtime')`).get()!;
    return {
      calls: Number(row.calls), pending: Number(row.total) - Number(row.calls),
      used: Number(row.used), reservedOrUsed: Number(row.reservedOrUsed), limit: this.#limit,
    };
  }

  reserve: Reserve = (model, kind) => {
    // At most 4,000 UTF-16 code units of input, plus JSON escaping, instructions and schema.
    const maxUSD = estimateUSD({ model, inputTokens: kind === 'search' ? 64_000 : 32_000,
      outputTokens: outputLimit, webSearches: kind === 'search' ? 1 : 0 });
    this.#db.exec('BEGIN IMMEDIATE');
    let id: number | bigint;
    try {
      if (this.summary().reservedOrUsed + maxUSD > this.#limit) {
        throw new ClientError(429, 'Osiągnięto lokalny limit kosztów AI. Sprawdź budżet przed kolejną próbą.');
      }
      id = this.#db.prepare("INSERT INTO costs VALUES(date('now','localtime'),?,?,0)")
        .run(model, maxUSD).lastInsertRowid;
      this.#db.exec('COMMIT');
    } catch (error) {
      this.#db.exec('ROLLBACK');
      throw error;
    }
    return usage => {
      // If the connection failed after dispatch, the provider may still have billed us.
      if (usage) this.#db.prepare('UPDATE costs SET usd=?, settled=1 WHERE rowid=? AND settled=0')
        .run(estimateUSD(usage), id);
    };
  };

  close() {
    this.#db.close();
  }
}
