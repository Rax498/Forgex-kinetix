// Shared by every event type: config, intents, the common parts of views, messages.
import { z } from 'zod';
import { PersonaSchema, ShowSpecSchema, type ShowInfo, type ActivityId } from './show';

/** Engines. 'show' is not a game.yaml type: it runs a running order of the others (events/show). */
export const EVENT_TYPES = ['quest', 'talk', 'auction', 'open', 'show'] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** Host modules: the same engine, set up for a kind of room. Shown as groups on the host's first screen. */
export const MODULES = ['learning', 'social', 'gaming', 'event'] as const;
export type Module = (typeof MODULES)[number];

const Text = z.string().trim().min(1);

/** Common fields of games/<id>/game.yaml. Each event type extends this. */
export const GameMetaSchema = z.object({
  id: z.string(),
  type: z.enum(EVENT_TYPES),
  module: z.enum(MODULES).default('event'),
  title: Text,
  description: Text,
  /** An icon name from apps/web/src/icons.tsx. */
  icon: z.string().default('dices'),
  /** UI theme name, defined in apps/web/src/themes.css (or a built-in daisyUI theme). */
  theme: z.string().default('kinetix'),
  maxPlayers: z.number().int().min(1).default(8),
  /** The host's name and way of speaking, used in every AI call. */
  persona: PersonaSchema.optional(),
});
export type GameMeta = z.infer<typeof GameMetaSchema>;

/** What GET /api/games returns for the host's event picker. */
export type GameSummary = Pick<GameMeta, 'id' | 'type' | 'module' | 'title' | 'description' | 'icon' | 'theme' | 'maxPlayers' | 'persona'> & {
  /** The builder activity this template is a block of. */
  activity: ActivityId | null;
  /** The template's default material, shown in the builder when customising ('' if it has none). */
  material: string;
  /** The template's own number of situations / rounds / lots / scenes, and seconds per turn. */
  count: number;
  seconds: number;
  /** Quiz templates: the buzzer is on. */
  buzzer: boolean;
};

/** One live room, as GET /api/rooms lists it for the operations screen. No keys or answers. */
export interface RoomSummary {
  roomId: string;
  gameId: string;
  title: string;
  icon: string;
  module: Module;
  phase: string;
  players: number;
  connected: number;
  /** Whose turn it is now, if any. */
  turnName: string | null;
  aiStatus: AiStatus;
  voice: boolean;
  createdAt: number;
}

/** languages/<code>.json: everything that changes with the language. */
export const LanguageSchema = z.object({
  code: z.string(),
  speechCode: z.string(),
  aiLanguageLine: Text,
  /** Hey Koala voice: language name for the agent, Sarvam speech-to-text and text-to-speech config. */
  voice: z.object({ name: z.string().default('English'), stt: z.unknown(), tts: z.unknown() }),
  lines: z.record(z.string(), z.string()),
  mock: z.record(z.string(), z.string()),
  ui: z.record(z.string(), z.string()),
});
export type Language = z.infer<typeof LanguageSchema>;

// ---------- Intents (browser -> server) ----------
export const IntentSchema = z.discriminatedUnion('type', [
  // host
  z.object({
    type: z.literal('createRoom'),
    gameId: z.string().optional(),
    prompt: z.string().max(4000).optional(),
    /** A custom event from the builder; gameId and prompt are then ignored. */
    show: ShowSpecSchema.optional(),
  }),
  z.object({ type: z.literal('hostResume'), roomId: z.string(), hostKey: z.string() }),
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('skip') }),
  z.object({ type: z.literal('endGame') }),
  /** Speak button on the laptop: an answer for whoever's turn it is. */
  z.object({ type: z.literal('actFor'), turnId: z.string(), text: z.string().trim().min(1).max(600) }),
  // host, custom events only (start = start the next block)
  z.object({ type: z.literal('applyChange'), id: z.string() }),
  z.object({ type: z.literal('dismissChanges') }),
  z.object({ type: z.literal('extendBlock') }),
  z.object({ type: z.literal('skipBlock') }),
  z.object({ type: z.literal('dropBlock'), index: z.number().int().min(0) }),
  z.object({ type: z.literal('moveBlock'), index: z.number().int().min(0), dir: z.union([z.literal(-1), z.literal(1)]) }),
  // player
  /** Flexible host: vote in the open poll. */
  z.object({ type: z.literal('vote'), pollId: z.string(), option: z.number().int().min(0).max(5) }),
  /** Laptop: run a host tool by hand (flexible host). */
  z.object({ type: z.literal('hostTool'), tool: z.enum(['toss', 'dice']) }),
  /** Buzzer quiz: buzz in to answer the open question. */
  z.object({ type: z.literal('buzz'), buzzId: z.string() }),
  /** Auction buzzer: bid on the current lot. No amount = the next valid bid. */
  z.object({ type: z.literal('bid'), lotId: z.string(), amount: z.number().int().positive().optional() }),
  z.object({ type: z.literal('join'), roomId: z.string(), name: z.string().trim().min(1).max(20) }),
  z.object({ type: z.literal('resume'), roomId: z.string(), playerId: z.string() }),
  z.object({ type: z.literal('pickHero'), hero: z.string() }),
  z.object({
    type: z.literal('act'),
    turnId: z.string(),
    text: z.string().trim().min(1).max(600),
    via: z.enum(['voice', 'text']),
  }),
]);
export type Intent = z.infer<typeof IntentSchema>;

// ---------- Views (server -> browser, built per recipient) ----------
export type Result = 'won' | 'lost' | 'done' | 'stopped';
export type AiStatus = 'ok' | 'offline';

export interface PlayerPublic {
  id: string;
  name: string;
  connected: boolean;
  score: number;
  /** Role icon and name (quest heroes); null when the event has no roles. */
  icon: string | null;
  roleName: string | null;
  items: string[];
}
export interface LogLine {
  id: number;
  kind: 'narration' | 'action' | 'system';
  text: string;
}
export interface TurnInfo {
  turnId: string;
  playerId: string;
  playerName: string;
  /** Until the clock reaches 0 (counted from now, includes the wait below). */
  msLeft: number;
  msTotal: number;
  /** The host is still speaking: the clock starts after this many ms (0 = it is running). */
  msToOpen: number;
}
/** Fields every event's view has. `phase` is 'preparing' | 'lobby' | event phases | 'ended'. */
export interface BaseView {
  appName: string;
  theme: string;
  lang: string;
  roomId: string;
  gameId: string;
  title: string;
  phase: string;
  players: PlayerPublic[];
  turn: TurnInfo | null;
  log: LogLine[];
  result: Result | null;
  aiStatus: AiStatus;
  /** Set when the room runs a custom event (a show): the running order, clock and totals. */
  show?: ShowInfo;
}
export interface HostFields {
  role: 'host';
  joinUrl: string;
}
export interface PlayerFields {
  role: 'player';
  you: { id: string; name: string };
  yourTurn: boolean;
}

// ---------- Helpers ----------
/** Fill "{name}" style placeholders. */
export function fmt(text: string, vars: Record<string, string | number> = {}): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
