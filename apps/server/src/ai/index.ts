// Picks the AI provider from config and wraps calls with timeout, one retry and a safe fallback.
import type { Language, Ruling } from '@app/shared';
import { config } from '../config';
import { createBedrockLlm, createOpenRouterLlm } from './claude';
import { checkRuling } from './guard';
import { createMockLlm } from './mock';
import type { Llm, RulingContext } from './types';

export type { Llm, RulingContext } from './types';

export function createLlm(kind: string, lang: Language): Llm {
  switch (kind) {
    case 'mock':
      return createMockLlm(lang);
    case 'openrouter':
      if (!config.openrouterKey) throw new Error('LLM=openrouter needs OPENROUTER_API_KEY in .env');
      return createOpenRouterLlm({
        apiKey: config.openrouterKey,
        model: config.openrouterModel,
        effort: config.aiEffort,
        timeoutMs: config.aiTimeoutMs,
      });
    case 'bedrock':
      return createBedrockLlm({ model: config.bedrockModel, effort: config.aiEffort, timeoutMs: config.aiTimeoutMs });
    default:
      throw new Error(`Unknown LLM=${kind}. Use openrouter, bedrock or mock.`);
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`AI timeout after ${ms} ms`)), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

export async function getRuling(
  llm: Llm,
  ctx: RulingContext,
  timeoutMs: number,
  safeLine: string,
): Promise<{ ruling: Ruling; source: 'ai' | 'retry' | 'fallback' }> {
  for (const source of ['ai', 'retry'] as const) {
    try {
      const ruling = checkRuling(await withTimeout(llm.rule(ctx), timeoutMs), ctx);
      if (ruling) return { ruling, source };
      console.warn(`[ai] ${llm.name} gave an invalid ruling (${source})`);
    } catch (err) {
      console.warn(`[ai] ${llm.name} failed (${source}):`, (err as Error).message);
    }
  }
  return { ruling: { kind: 'auto', narration: safeLine, effects: [] }, source: 'fallback' };
}
