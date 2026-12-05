// One append-only log file per session: data/logs/<roomId>.jsonl
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { ROOT } from '../config';

const DIR = path.join(ROOT, 'data', 'logs');
// Writes are chained so lines land in the order they were recorded.
let chain: Promise<unknown> = mkdir(DIR, { recursive: true }).catch(() => {});

export function recordEvent(roomId: string, entry: Record<string, unknown>): void {
  const line = JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n';
  chain = chain
    .then(() => appendFile(path.join(DIR, `${roomId}.jsonl`), line))
    .catch((err) => console.warn('[log] write failed:', err.message));
}
