/** One AI job: what to ask, the reply format, and what the mock returns. */
export interface AiRequest {
  /** For logs, e.g. 'quest.rule'. */
  name: string;
  system: string;
  prompt: string;
  /** JSON schema of the reply (structured output). */
  jsonSchema: Record<string, unknown>;
  maxTokens?: number;
  /** Overrides AI_TIMEOUT_MS, e.g. for tasks that write a lot. */
  timeoutMs?: number;
  /** What LLM=mock returns (tests and offline work). */
  mock(): unknown;
}

/** An AI request plus how to check the reply and what to use if the AI fails. */
export interface AiTask<T> extends AiRequest {
  /** Validate and convert the raw reply. null = reject (counts as a failed attempt). */
  parse(raw: unknown): T | null;
  /** Used after one retry fails. Without it, runTask throws. */
  fallback?: T;
}

/** Any AI provider (OpenRouter, Bedrock, mock). Returns the raw JSON reply. */
export interface Llm {
  readonly name: string;
  generate(request: AiRequest): Promise<unknown>;
}
