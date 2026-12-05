// Loads and validates content files. A bad file stops the server with a clear message.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { z } from 'zod';
import { LanguageSchema, type Language } from '@app/shared';
import { ROOT } from '../config';

/** Reads a .json or .yaml file (path from the repo root) and checks it against a schema. */
export function loadFile<T>(schema: z.ZodType<T>, file: string): T {
  const raw = readFileSync(path.join(ROOT, file), 'utf8');
  const data = file.endsWith('.json') ? JSON.parse(raw) : parseYaml(raw);
  const result = schema.safeParse(data);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid content file ${file}:\n${problems}`);
  }
  return result.data;
}

export const loadLanguage = (code: string): Language => loadFile(LanguageSchema, `languages/${code}.json`);

/** A content folder's file for a language; English is used until that language's file is written. */
export function contentFile(dir: string, lang: string): string {
  return existsSync(path.join(ROOT, dir, `${lang}.yaml`)) ? `${dir}/${lang}.yaml` : `${dir}/en.yaml`;
}

/** Folder names under games/ that contain a game.yaml. */
export function listGameIds(): string[] {
  const dir = path.join(ROOT, 'games');
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(path.join(dir, d.name, 'game.yaml')))
    .map((d) => d.name)
    .sort();
}
