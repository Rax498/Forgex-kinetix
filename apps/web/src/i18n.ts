// Screen text comes from languages/<code>.json. Add a language: import it and add it to PACKS.
import { fmt } from '@app/shared';
import en from '../../../languages/en.json';

const PACKS: Record<string, typeof en> = { en };

export function pack(lang = 'en') {
  return PACKS[lang] ?? en;
}

/** Translate a UI key for a language, filling {placeholders}. */
export function t(lang: string | undefined, key: string, vars?: Record<string, string | number>): string {
  const ui = pack(lang).ui as Record<string, string>;
  return fmt(ui[key] ?? key, vars);
}
