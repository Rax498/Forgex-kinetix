// Quest event: a D&D-style story game (heroes, scenes, d20 rolls, tide).
import { z } from 'zod';
import { GameMetaSchema, type BaseView, type HostFields, type PlayerFields } from './common';

export const ABILITIES = ['strength', 'agility', 'spirit', 'wits'] as const;
export type Ability = (typeof ABILITIES)[number];
export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const HERO_IDS = ['warrior', 'trickster', 'healer', 'seer'] as const;
export type HeroId = (typeof HERO_IDS)[number];

// ---------- AI ruling (the AI returns data; code decides) ----------
const Narration = z.string().trim().min(1).max(600);

export const EffectSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('give_item'), item: z.string() }),
  z.object({ type: z.literal('take_item'), item: z.string() }),
  z.object({ type: z.literal('set_flag'), flag: z.string() }),
  z.object({ type: z.literal('npc_attitude'), npc: z.string(), attitude: z.enum(['friendly', 'neutral', 'hostile']) }),
  z.object({ type: z.literal('reveal_lore'), lore: z.string() }),
]);
export type Effect = z.infer<typeof EffectSchema>;
const Effects = z.array(EffectSchema).max(3).default([]);

export const OutcomeSchema = z.object({ narration: Narration, effects: Effects });
export type Outcome = z.infer<typeof OutcomeSchema>;

export const RulingSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('impossible'), narration: Narration }),
  z.object({ kind: z.literal('auto'), narration: Narration, effects: Effects }),
  z.object({
    kind: z.literal('roll'),
    ability: z.enum(ABILITIES),
    difficulty: z.enum(DIFFICULTIES),
    dangerous: z.boolean(),
    onSuccess: OutcomeSchema,
    onFailure: OutcomeSchema,
  }),
]);
export type Ruling = z.infer<typeof RulingSchema>;

// ---------- Content files ----------
const Text = z.string().trim().min(1);
const HeroConfig = z.object({ ability: z.enum(ABILITIES) });

/** games/<id>/game.yaml for type: quest. Numbers only; text lives in the world file. */
export const QuestGameSchema = GameMetaSchema.extend({
  type: z.literal('quest'),
  world: z.string(),
  playScenes: z.number().int().min(1),
  heroes: z.object({ warrior: HeroConfig, trickster: HeroConfig, healer: HeroConfig, seer: HeroConfig }),
  rules: z.object({
    dieSides: z.number().int(),
    strongBonus: z.number().int(),
    helpBonus: z.number().int(),
    needed: z.object({ easy: z.number().int(), medium: z.number().int(), hard: z.number().int() }),
    tideExtra: z.number().int(),
    goalSuccesses: z.number().int().min(1),
    turnSeconds: z.number().int().min(5),
    successScore: z.number().int(),
  }),
});
export type QuestGame = z.infer<typeof QuestGameSchema>;

const HeroText = z.object({ name: Text, description: Text, icon: z.string().default('⭐') });
export const SceneSchema = z.object({
  id: z.string(),
  title: Text,
  goal: Text,
  situation: Text,
  ideas: z.array(Text).length(3),
  seerClue: Text,
});
export type Scene = z.infer<typeof SceneSchema>;

/** worlds/<id>/<lang>.yaml: all world text in one language. */
export const WorldSchema = z.object({
  title: Text,
  intro: Text,
  heroes: z.object({ warrior: HeroText, trickster: HeroText, healer: HeroText, seer: HeroText }),
  items: z.record(z.string(), Text),
  flags: z.record(z.string(), Text),
  npcs: z.record(z.string(), Text),
  lore: z.record(z.string(), Text),
  scenes: z.array(SceneSchema).min(1),
});
export type World = z.infer<typeof WorldSchema>;

// ---------- Views ----------
export interface RollInfo {
  id: number;
  playerName: string;
  ability: Ability;
  d20: number;
  bonus: number;
  total: number;
  needed: number;
  success: boolean;
}
export interface QuestView extends BaseView {
  kind: 'quest';
  intro: string;
  heroes: { id: HeroId; name: string; description: string; icon: string; takenBy: string | null }[];
  scene: { number: number; total: number; title: string; goal: string; successes: number; needed: number } | null;
  tide: { value: number; limit: number };
  lastRoll: RollInfo | null;
}
export interface QuestHostView extends QuestView, HostFields {}
export interface QuestPlayerView extends QuestView, PlayerFields {
  hero: HeroId | null;
  ideas: string[];
}
