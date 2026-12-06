// Claude as the AI provider: OpenRouter (default) or Amazon Bedrock. Prompts live with each event.
import Anthropic from '@anthropic-ai/sdk';
import { AnthropicBedrockMantle } from '@anthropic-ai/bedrock-sdk';
import type { AiRequest, Llm } from './types';

type Effort = 'low' | 'medium' | 'high';
type MessagesClient = { messages: Anthropic['messages'] };

/** Sends one request with structured output and returns the parsed JSON reply. */
function createClaudeLlm(name: string, client: MessagesClient, model: string, effort: Effort): Llm {
  return {
    name,
    async generate(req: AiRequest) {
      const t0 = Date.now();
      const response = await client.messages.create({
        model,
        max_tokens: req.maxTokens ?? 4000,
        system: req.system,
        messages: [{ role: 'user', content: req.prompt }],
        output_config: { effort, format: { type: 'json_schema', schema: req.jsonSchema } },
      });
      const u = response.usage;
      console.log(`[ai] ${req.name} ${model}: ${u.input_tokens} in, ${u.output_tokens} out (incl. thinking), ${Date.now() - t0} ms`);
      if (response.stop_reason === 'refusal') throw new Error('model refused');
      if (response.stop_reason === 'max_tokens') throw new Error('hit max_tokens');
      const text = response.content.find((b) => b.type === 'text');
      if (!text || text.type !== 'text') throw new Error('no text in response');
      return JSON.parse(text.text);
    },
  };
}

// maxRetries 0 everywhere: runTask() already retries once, then falls back. Timeouts are in runTask too.

/** Claude through OpenRouter's Anthropic-format endpoint. Auth: OPENROUTER_API_KEY as a Bearer token. */
export function createOpenRouterLlm(opts: { apiKey: string; model: string; effort: Effort }): Llm {
  const client = new Anthropic({
    baseURL: 'https://openrouter.ai/api',
    authToken: opts.apiKey,
    apiKey: null, // don't pick up ANTHROPIC_API_KEY from the shell
    maxRetries: 0,
  });
  return createClaudeLlm(`openrouter:${opts.model}`, client, opts.model, opts.effort);
}

/** Claude on Amazon Bedrock. Auth from env: AWS_BEARER_TOKEN_BEDROCK or AWS keys, plus AWS_REGION. */
export function createBedrockLlm(opts: { model: string; effort: Effort }): Llm {
  const client = new AnthropicBedrockMantle({
    maxRetries: 0,
    // @anthropic-ai/bedrock-sdk 1.2.1 sends both `authorization` and `x-api-key`; Bedrock rejects that (401).
    fetch: (url, init) => {
      const headers = new Headers(init?.headers);
      if (headers.has('authorization')) headers.delete('x-api-key');
      return fetch(url, { ...init, headers });
    },
  });
  return createClaudeLlm(`bedrock:${opts.model}`, client, opts.model, opts.effort);
}
