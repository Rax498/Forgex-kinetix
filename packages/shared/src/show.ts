// A show: a custom event built by the organiser. One host persona and a timed running order of activities
// (blocks). Each block runs as a normal session of its activity, with the same people.
import { z } from 'zod';

/** Library the event builder offers. Each maps to an engine and a default template (server events/activities.ts). */
export const ACTIVITY_IDS = ['open', 'check', 'discussion', 'auction', 'quest'] as const;
export type ActivityId = (typeof ACTIVITY_IDS)[number];

/** Host tools: abilities the host uses in a part. Any part may use any of them; nothing is locked. */
export const HOST_TOOL_IDS = ['turns', 'timer', 'buzzer', 'judge', 'scoreboard', 'toss', 'dice', 'poll', 'worldbuilder', 'report', 'bidclock'] as const;
export type HostToolId = (typeof HOST_TOOL_IDS)[number];

/** What each starting point pre-selects. The organiser may switch any of them on or off, or add others. */
export const PRESET_TOOLS: Record<ActivityId, HostToolId[]> = {
  open: [],
  check: ['turns', 'timer', 'judge', 'scoreboard', 'report'],
  discussion: ['turns', 'timer', 'judge', 'scoreboard', 'report'],
  auction: ['bidclock', 'scoreboard'],
  quest: ['worldbuilder', 'turns', 'timer', 'dice', 'judge', 'scoreboard'],
};

/**
 * Which tool sets a starting point's built-in engine can run: the tools it must have, and the ones it can
 * do with or without. Any other set runs on the flexible host.
 */
const ENGINE: Partial<Record<ActivityId, { must: HostToolId[]; may: HostToolId[]; oneOf?: HostToolId[] }>> = {
  check: { must: ['scoreboard', 'report'], may: ['timer', 'judge'], oneOf: ['turns', 'buzzer'] },
  discussion: { must: ['turns', 'scoreboard', 'report'], may: ['timer', 'judge'] },
  quest: { must: ['turns', 'dice', 'judge', 'scoreboard'], may: ['timer', 'worldbuilder'] },
  auction: { must: ['bidclock', 'scoreboard'], may: [] },
};

/** True if this starting point's built-in engine runs exactly these tools (else: the flexible host). */
export function usesEngine(activity: ActivityId, tools: readonly HostToolId[]): boolean {
  const e = ENGINE[activity];
  if (!e) return false;
  const set = new Set(tools);
  if (!e.must.every((t) => set.has(t))) return false;
  if (e.oneOf && e.oneOf.filter((t) => set.has(t)).length !== 1) return false;
  if (activity === 'check' && set.has('buzzer') && !set.has('judge')) return false; // the buzzer needs a judge
  const allowed = new Set([...e.must, ...e.may, ...(e.oneOf ?? [])]);
  return [...set].every((t) => allowed.has(t));
}

/** The tools of a block: its own list, or (older events) the preset with its switches applied. */
export function blockTools(b: { activity: ActivityId; tools?: HostToolId[]; buzzer?: boolean; timer?: boolean; judge?: boolean; worldBuilder?: boolean }): HostToolId[] {
  if (b.tools) return [...new Set(b.tools)];
  let t = [...PRESET_TOOLS[b.activity]];
  if (b.activity === 'check' && b.buzzer) t = t.map((x) => (x === 'turns' ? 'buzzer' : x));
  if (b.timer === false) t = t.filter((x) => x !== 'timer');
  if (b.judge === false && !b.buzzer) t = t.filter((x) => x !== 'judge');
  if (b.worldBuilder === false) t = t.filter((x) => x !== 'worldbuilder');
  return t;
}

export const PersonaSchema = z.object({
  name: z.string().trim().min(1).max(30),
  /** How the host speaks, e.g. "Upbeat college-fest MC, short sentences, light jokes". */
  style: z.string().trim().max(300).default(''),
});
export type Persona = z.infer<typeof PersonaSchema>;

export const ShowBlockSchema = z.object({
  activity: z.enum(ACTIVITY_IDS),
  /** A template (games/<id>) of the same activity whose settings and default material this block starts from. */
  template: z.string().max(40).optional(),
  title: z.string().trim().max(60).optional(),
  /** The organiser's prompt for this block: material, topic, facts or a list. Empty = the template's. */
  material: z.string().max(4000).default(''),
  /** Situations, questions, rounds, lots or scenes (depends on the activity). */
  count: z.number().int().min(1).max(20).optional(),
  /** Seconds per answer, turn or bid clock. */
  seconds: z.number().int().min(5).max(180).optional(),
  /** Planned length, for the event clock. */
  minutes: z.number().int().min(1).max(60).default(5),
  /** May be dropped if the event runs late. */
  optional: z.boolean().default(false),
  /** Host tools the organiser picks. buzzer (quiz): first to buzz answers, instead of turns. */
  buzzer: z.boolean().default(false),
  /** AI judge off (quiz, discussion): the host moderates without scoring; no AI call per answer. */
  judge: z.boolean().default(true),
  /** Turn timer off = no time limit; the host moves on with Skip. */
  timer: z.boolean().default(true),
  /** Story game: build the world from the prompt (off = the ready village story). */
  worldBuilder: z.boolean().default(true),
  /** The host tools of this part (any of them). When given, they replace buzzer/timer/judge/worldBuilder. */
  tools: z.array(z.enum(HOST_TOOL_IDS)).max(HOST_TOOL_IDS.length).optional(),
});
export type ShowBlock = z.infer<typeof ShowBlockSchema>;

export const ShowSpecSchema = z.object({
  title: z.string().trim().min(1).max(60),
  persona: PersonaSchema,
  /** The host's language for this event (a languages/<code>.json). */
  lang: z.string().max(5).default('en'),
  /**
   * Event details for the AI: schedule, venue, rules, FAQ, speakers, prizes... The host uses them as
   * reference in every AI call of the event; a quiz with no prompt of its own is written from them.
   */
  reference: z.string().max(12000).default(''),
  blocks: z.array(ShowBlockSchema).min(1).max(6),
});
export type ShowSpec = z.infer<typeof ShowSpecSchema>;
export type ShowSpecInput = z.input<typeof ShowSpecSchema>;

/** A ready event, from recipes/<id>.yaml. */
export const RecipeSchema = ShowSpecSchema.extend({ id: z.string(), description: z.string().default('') });
export type Recipe = z.infer<typeof RecipeSchema>;

export interface Range {
  min: number;
  max: number;
  default: number;
}

/** One activity, as GET /api/library describes it. Names and descriptions come from the language file (tool_<id>). */
export interface ActivityInfo {
  id: ActivityId;
  icon: string;
  /** The template used when a block names none. */
  template: string;
  minPlayers: number;
  maxPlayers: number;
  count: Range;
  seconds: Range;
  /** Host tools the organiser can switch for this activity. */
  buzzer: boolean;
  timer: boolean;
  judge: boolean;
  /** The organiser's prompt becomes a new world (story activity). */
  worldBuilder: boolean;
}

export interface LibraryResponse {
  activities: ActivityInfo[];
  recipes: Recipe[];
  languages: string[];
}

/** A change the event clock proposes; the organiser applies it or not. */
export interface ShowChange {
  id: string;
  kind: 'trim' | 'shorter' | 'drop';
  block: number;
  blockTitle: string;
  from: number;
  to: number;
  /** Minutes it should save (estimate). */
  saves: number;
}

export type BlockStatus = 'next' | 'live' | 'done' | 'dropped';

/** What every view of a show carries, so screens can draw the running order. */
export interface ShowInfo {
  title: string;
  host: string;
  /** The block running now (or just finished), -1 before the start. */
  index: number;
  blocks: {
    activity: ActivityId;
    title: string;
    minutes: number;
    optional: boolean;
    status: BlockStatus;
    /** Minutes it took, once done. */
    usedMinutes: number | null;
    count: number | null;
    seconds: number | null;
    buzzer: boolean;
    timer: boolean;
    judge: boolean;
    tools: HostToolId[];
    /** Run by the starting point's built-in engine (false: the flexible host). */
    engine: boolean;
  }[];
  /** A block has finished and the host has not started the next one yet. */
  between: boolean;
  /** Event clock: minutes since the start, and minutes behind plan (negative = ahead). Null before the start. */
  clock: { elapsed: number; behind: number } | null;
  changes: ShowChange[];
  /** Total score per person over all blocks so far, highest first. */
  leaderboard: { id: string; name: string; score: number }[];
}
