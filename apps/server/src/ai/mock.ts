// Mock AI: lets the whole game run with no network services.
import { fmt, type Ability, type Language } from '@app/shared';
import type { Llm } from './types';

// English-only keywords: this is test code, not product text.
const KEYWORDS: [RegExp, Ability][] = [
  [/\b(push|lift|fight|break|carry|ring|pull|smash)\b/, 'strength'],
  [/\b(sneak|climb|run|jump|hide|dodge|steal)\b/, 'agility'],
  [/\b(pray|heal|calm|bless|apologi[sz]e|comfort)\b/, 'spirit'],
  [/\b(search|look|read|study|ask|think|listen|follow)\b/, 'wits'],
];
const IMPOSSIBLE = /\b(fly|teleport|kill the king)\b/;

export function createMockLlm(lang: Language, delayMs = 400): Llm {
  return {
    name: 'mock',
    async rule(ctx) {
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      const words = ctx.words.toLowerCase();
      const name = ctx.actor.name;
      if (IMPOSSIBLE.test(words)) {
        return { kind: 'impossible', narration: fmt(lang.mock.impossible, { name }) };
      }
      const ability = KEYWORDS.find(([re]) => re.test(words))?.[1] ?? ctx.actor.strongAbility;
      const short = ctx.words.replace(/^i\s+/i, '').replace(/[.!?]+$/, '');
      return {
        kind: 'roll',
        ability,
        difficulty: 'medium',
        dangerous: false,
        onSuccess: { narration: fmt(lang.mock.success, { name, words: short }), effects: [] },
        onFailure: { narration: fmt(lang.mock.failure, { name, words: short }), effects: [] },
      };
    },
  };
}
