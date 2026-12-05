// Loads and validates content files. A bad file stops the server with a clear message.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { z } from 'zod';
import { GameSchema, LanguageSchema, WorldSchema, type Game, type Language, type World } from '@app/shared';
import { ROOT } from '../config';

function load<T>(schema: z.ZodType<T>, file: string): T {
  const full = path.join(ROOT, file);
  const raw = readFileSync(full, 'utf8');
  const data = file.endsWith('.json') ? JSON.parse(raw) : parseYaml(raw);
  const result = schema.safeParse(data);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid content file ${file}:\n${problems}`);
  }
  return result.data;
}

export const loadLanguage = (code: string): Language => load(LanguageSchema, `languages/${code}.json`);
export const loadGame = (id: string): Game => load(GameSchema, `games/${id}/game.yaml`);
export const loadWorld = (id: string, lang: string): World => load(WorldSchema, `worlds/${id}/${lang}.yaml`);

export interface Content {
  game: Game;
  world: World;
  lang: Language;
}

export function loadContent(gameId: string, langCode: string): Content {
  const game = loadGame(gameId);
  return { game, world: loadWorld(game.world, langCode), lang: loadLanguage(langCode) };
}
