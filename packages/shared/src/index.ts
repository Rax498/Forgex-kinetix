// Shared contract between server and web: schemas, intents, views.
import { z } from 'zod';

// ---------- Basic ids ----------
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

/** games/<id>/game.yaml: rules and numbers, no player-facing text. */
export const GameSchema = z.object({
  id: z.string(),
  world: z.string(),
  /** UI theme name, defined in apps/web/src/themes.css (or any built-in daisyUI theme). */
  theme: z.string().default('dungeon'),
  playScenes: z.number().int().min(1),
  maxPlayers: z.number().int().min(1),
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
export type Game = z.infer<typeof GameSchema>;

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

/** languages/<code>.json: everything that changes with the language. */
export const LanguageSchema = z.object({
  code: z.string(),
  speechCode: z.string(),
  aiLanguageLine: Text,
  voice: z.object({ stt: z.unknown(), tts: z.unknown() }),
  lines: z.record(z.string(), z.string()),
  mock: z.record(z.string(), z.string()),
  ui: z.record(z.string(), z.string()),
});
export type Language = z.infer<typeof LanguageSchema>;

// ---------- Intents (browser -> server) ----------
export const IntentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('createRoom') }),
  z.object({ type: z.literal('hostResume'), roomId: z.string(), hostKey: z.string() }),
  z.object({ type: z.literal('join'), roomId: z.string(), name: z.string().trim().min(1).max(20) }),
  z.object({ type: z.literal('resume'), roomId: z.string(), playerId: z.string() }),
  z.object({ type: z.literal('pickHero'), hero: z.enum(HERO_IDS) }),
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('skip') }),
  z.object({
    type: z.literal('act'),
    turnId: z.string(),
    text: z.string().trim().min(1).max(300),
    via: z.enum(['voice', 'text']),
  }),
]);
export type Intent = z.infer<typeof IntentSchema>;

// ---------- Views (server -> browser, built per recipient) ----------
export type Phase = 'lobby' | 'acting' | 'resolving' | 'ended';

export interface PlayerPublic {
  id: string;
  name: string;
  hero: HeroId | null;
  heroName: string | null;
  heroIcon: string | null;
  items: string[];
  score: number;
  connected: boolean;
}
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
export interface LogLine {
  id: number;
  kind: 'narration' | 'action' | 'system';
  text: string;
}
export interface PublicView {
  appName: string;
  theme: string;
  lang: string;
  roomId: string;
  phase: Phase;
  worldTitle: string;
  intro: string;
  players: PlayerPublic[];
  heroes: { id: HeroId; name: string; description: string; icon: string; takenBy: string | null }[];
  scene: { number: number; total: number; title: string; goal: string; successes: number; needed: number } | null;
  tide: { value: number; limit: number };
  turn: { turnId: string; playerId: string; playerName: string; msLeft: number; msTotal: number } | null;
  lastRoll: RollInfo | null;
  log: LogLine[];
  result: 'won' | 'lost' | null;
}
export interface HostView extends PublicView {
  role: 'host';
  joinUrl: string;
}
export interface PlayerView extends PublicView {
  role: 'player';
  you: { id: string; name: string; hero: HeroId | null };
  yourTurn: boolean;
  ideas: string[];
}

export type ServerMessage =
  | { type: 'roomCreated'; roomId: string; hostKey: string }
  | { type: 'joined'; roomId: string; playerId: string }
  | { type: 'view'; view: HostView | PlayerView }
  | { type: 'error'; code: string };

// ---------- Helpers ----------
/** Fill "{name}" style placeholders. */
export function fmt(text: string, vars: Record<string, string | number> = {}): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
