// Picks the AI provider from config and runs tasks with a timeout, one retry and a fallback.
import { config } from '../config';
import { createBedrockLlm, createOpenRouterLlm } from './claude';
import { createMockLlm } from './mock';
import type { AiTask, Llm } from './types';

export type { AiRequest, AiTask, Llm } from './types';

export function createLlm(kind: string): Llm {
  switch (kind) {
    case 'openrouter':
      if (!config.openrouterKey) throw new Error('LLM=openrouter needs OPENROUTER_API_KEY in .env');
      return createOpenRouterLlm({ apiKey: config.openrouterKey, model: config.openrouterModel, effort: config.aiEffort });
    case 'bedrock':
      return createBedrockLlm({ model: config.bedrockModel, effort: config.aiEffort });
    case 'mock':
      return createMockLlm();
    default:
      throw new Error(`Unknown LLM=${kind}. Use openrouter, bedrock or mock.`);
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout after ${ms} ms`)), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

export type TaskSource = 'ai' | 'retry' | 'fallback';

/** Runs a task: try, retry once, then use the fallback (or throw if there is none). */
export async function runTask<T>(llm: Llm, task: AiTask<T>, timeoutMs: number): Promise<{ value: T; source: TaskSource }> {
  for (const source of ['ai', 'retry'] as const) {
    try {
      const value = task.parse(await withTimeout(llm.generate(task), task.timeoutMs ?? timeoutMs));
      if (value !== null) return { value, source };
      console.warn(`[ai] ${task.name}: invalid reply from ${llm.name} (${source})`);
    } catch (err) {
      console.warn(`[ai] ${task.name}: ${llm.name} failed (${source}): ${(err as Error).message}`);
    }
  }
  if (task.fallback !== undefined) return { value: task.fallback, source: 'fallback' };
  throw new Error(`AI task ${task.name} failed`);
}
