import type { Ability, HeroId } from '@app/shared';

/** Everything the AI needs to rule on one action. */
export interface RulingContext {
  languageLine: string;
  worldTitle: string;
  scene: { title: string; goal: string; situation: string };
  actor: { name: string; hero: HeroId; heroName: string; strongAbility: Ability; items: string[] };
  party: { name: string; heroName: string }[];
  progress: { successes: number; needed: number; tide: number; tideLimit: number; finalScene: boolean };
  flags: string[];
  words: string;
  known: { items: string[]; flags: string[]; npcs: string[]; lore: string[] };
}

/** Any AI provider (mock, Bedrock, ...). Returns raw data; the guard checks it. */
export interface Llm {
  readonly name: string;
  rule(ctx: RulingContext): Promise<unknown>;
}
