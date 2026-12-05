// Mock AI: returns each task's own mock reply. For tests and offline work only.
import type { Llm } from './types';

export function createMockLlm(delayMs = 300): Llm {
  return {
    name: 'mock',
    async generate(req) {
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      return req.mock();
    },
  };
}
