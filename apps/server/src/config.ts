// All settings come from .env (see .env.example). Change behaviour here, not in code.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

try {
  process.loadEnvFile(path.join(ROOT, '.env'));
} catch {
  // no .env: defaults below
}

const env = process.env;

export const config = {
  appName: env.APP_NAME || 'Host Engine',
  lang: env.APP_LANG || 'en',
  game: env.GAME || 'dm-quest',
  /** Optional: override the game's UI theme (for trying themes). */
  theme: env.THEME || '',
  llm: env.LLM || 'mock',
  aiTimeoutMs: Number(env.AI_TIMEOUT_MS || 15000),
  bedrockModel: env.BEDROCK_MODEL_ID || 'anthropic.claude-opus-5-5',
  bedrockEffort: (env.BEDROCK_EFFORT || 'low') as 'low' | 'medium' | 'high',
  port: Number(env.PORT || 3001),
  webPort: Number(env.WEB_PORT || 5173),
  publicUrl: (env.PUBLIC_URL || '').replace(/\/$/, ''),
};
