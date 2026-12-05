// All settings come from .env (see .env.example). Change behaviour here, not in code.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

// Load .env. Values in .env win over the shell, so a stale shell variable can't silently
// change settings. Without a .env file (e.g. on a deploy server) the environment is used as is.
try {
  const fromFile = parseEnv(readFileSync(path.join(ROOT, '.env'), 'utf8'));
  Object.assign(process.env, fromFile);
} catch {
  // no .env: defaults below
}

const env = process.env;

export const config = {
  appName: env.APP_NAME || 'Kinetix',
  lang: env.APP_LANG || 'en',
  game: env.GAME || 'dm-quest',
  /** Optional: override the game's UI theme (for trying themes). */
  theme: env.THEME || '',
  /** AI provider: openrouter | bedrock | mock (mock = tests and offline only). */
  llm: env.LLM || 'openrouter',
  aiTimeoutMs: Number(env.AI_TIMEOUT_MS || 15000),
  /** low | medium | high: lower = faster turns. */
  aiEffort: (env.AI_EFFORT || 'low') as 'low' | 'medium' | 'high',
  openrouterKey: env.OPENROUTER_API_KEY || '',
  openrouterModel: env.OPENROUTER_MODEL || 'anthropic/claude-opus-5.5',
  bedrockModel: env.BEDROCK_MODEL_ID || 'anthropic.claude-opus-5-5',
  port: Number(env.PORT || 3001),
  webPort: Number(env.WEB_PORT || 5173),
  publicUrl: (env.PUBLIC_URL || '').replace(/\/$/, ''),
  /** Hey Koala voice (needs PUBLIC_URL with https, e.g. ngrok). */
  heykoalaKey: env.HEYKOALA_API_KEY || '',
  /** Host API (/api/v1): if set, other apps must send it as "x-api-key" to create rooms. */
  apiKey: env.API_KEY || '',
};
