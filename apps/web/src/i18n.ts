// Screen text comes from languages/<code>.json. Add a language: import it and add it to PACKS.
// A key missing from a language shows the English text.
import { fmt } from '@app/shared';
import en from '../../../languages/en.json';
import hi from '../../../languages/hi.json';
import kn from '../../../languages/kn.json';

type Pack = { speechCode: string; ui: Record<string, string> };
const PACKS: Record<string, Pack> = { en, kn, hi };

export function pack(lang = 'en'): Pack {
  return PACKS[lang] ?? en;
}

/** Translate a UI key for a language, filling {placeholders}. */
export function t(lang: string | undefined, key: string, vars?: Record<string, string | number>): string {
  const ui = pack(lang).ui;
  return fmt(ui[key] ?? (en.ui as Record<string, string>)[key] ?? key, vars);
}
