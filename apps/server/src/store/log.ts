// One append-only log file per game: data/logs/<roomId>.jsonl
import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { ROOT } from '../config';

const DIR = path.join(ROOT, 'data', 'logs');
let ready: Promise<unknown> | null = null;

export function recordEvent(roomId: string, entry: Record<string, unknown>): void {
  ready ??= mkdir(DIR, { recursive: true });
  const line = JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n';
  ready
    .then(() => appendFile(path.join(DIR, `${roomId}.jsonl`), line))
    .catch((err) => console.warn('[log] write failed:', err.message));
}
