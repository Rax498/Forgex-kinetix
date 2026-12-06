// All event types. Adding one: a folder here with its session, and a case in loadEvent().
// Templates are loaded once per language at startup; a bad file stops the server.
import {
  AuctionContentSchema,
  AuctionGameSchema,
  GameMetaSchema,
  OpenContentSchema,
  OpenGameSchema,
  QuestGameSchema,
  RecipeSchema,
  TalkContentSchema,
  TalkGameSchema,
  WorldSchema,
  type GameMeta,
  type GameSummary,
  type HostToolId,
  type Recipe,
  type ActivityId,
  type ActivityInfo,
} from '@app/shared';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../config';
import { contentFile, listGameIds, loadFile } from '../content/load';
import type { Session, SessionDeps } from '../engine/session';
import { AuctionSession } from './auction/session';
import { OpenSession } from './open/session';
import { QuestSession } from './quest/session';
import { TalkSession } from './talk/session';
import { ACTIVITIES, clamp, activityDef, activityOf } from './activities';

/** Settings a custom event may change on a template. */
export interface BlockPatch {
  count?: number;
  seconds?: number;
  /** Quiz / check: the buzzer host tool on (true) or off (false); undefined = the template's. */
  buzzer?: boolean;
  /** false: no turn timer (seconds 0 = no time limit). */
  timer?: boolean;
  /** false: no AI judge (quiz, discussion). */
  judge?: boolean;
  /** Flexible host only: the chosen host tools and how to run the part. */
  tools?: HostToolId[];
  style?: string;
}

interface Loaded {
  meta: GameMeta & { style?: string };
  /** Default material shown in the builder. */
  material: string;
  /** Default count and seconds, for the activity library. */
  count: number;
  seconds: number;
  buzzer: boolean;
  /** A fresh session; the game settings are copied, so a patch changes only this session. */
  make: (id: string, deps: SessionDeps, patch?: BlockPatch) => Session;
}

function loadEvent(gameId: string, lang: string): Loaded {
  const meta = loadFile(GameMetaSchema, `games/${gameId}/game.yaml`);
  switch (meta.type) {
    case 'quest': {
      const game = loadFile(QuestGameSchema, `games/${gameId}/game.yaml`);
      const world = loadFile(WorldSchema, contentFile(`worlds/${game.world}`, lang));
      return {
        meta: game,
        material: '',
        count: Math.min(game.playScenes, world.scenes.length),
        seconds: game.rules.turnSeconds,
        buzzer: false,
        make: (id, deps, p = {}) => {
          const g = { ...game, rules: { ...game.rules } };
          if (p.count) g.playScenes = Math.min(p.count, world.scenes.length);
          if (p.seconds !== undefined) g.rules.turnSeconds = p.seconds;
          return new QuestSession(id, g, world, deps);
        },
      };
    }
    case 'talk': {
      const game = loadFile(TalkGameSchema, `games/${gameId}/game.yaml`);
      const content = loadFile(TalkContentSchema, contentFile(`games/${gameId}`, lang));
      return {
        meta: game,
        material: content.material,
        count: game.prompts,
        seconds: game.turnSeconds,
        buzzer: game.mode === 'buzzer',
        make: (id, deps, p = {}) => {
          const mode = p.buzzer === undefined ? game.mode : p.buzzer ? 'buzzer' : 'turns';
          const judge = p.judge ?? game.judge;
          return new TalkSession(id, { ...game, mode, judge, prompts: p.count ?? game.prompts, turnSeconds: p.seconds ?? game.turnSeconds }, content, deps);
        },
      };
    }
    case 'auction': {
      const game = loadFile(AuctionGameSchema, `games/${gameId}/game.yaml`);
      const content = loadFile(AuctionContentSchema, contentFile(`games/${gameId}`, lang));
      return {
        meta: game,
        material: '',
        count: game.lots,
        seconds: game.bidSeconds,
        buzzer: false,
        make: (id, deps, p = {}) =>
          new AuctionSession(id, { ...game, lots: p.count ?? game.lots, bidSeconds: p.seconds ?? game.bidSeconds }, content, deps),
      };
    }
    case 'open': {
      const game = loadFile(OpenGameSchema, `games/${gameId}/game.yaml`);
      const content = loadFile(OpenContentSchema, contentFile(`games/${gameId}`, lang));
      return {
        meta: game,
        material: content.material,
        count: game.replies,
        seconds: 0,
        buzzer: false,
        make: (id, deps, p = {}) =>
          new OpenSession(id, { ...game, replies: p.count ?? game.replies, tools: p.tools ?? game.tools, style: p.style ?? game.style }, content, deps),
      };
    }
    case 'show':
      throw new Error(`games/${gameId}: type "show" is built in the app, not in game.yaml`);
  }
}

export interface EventCatalog {
  games: GameSummary[];
  activities: ActivityInfo[];
  recipes: Recipe[];
  create(gameId: string, sessionId: string, deps: SessionDeps): Session;
  /** One block of a custom event: its template (or the activity's default) with the block's settings. */
  createBlock(activity: ActivityId, template: string | undefined, sessionId: string, deps: SessionDeps, patch: BlockPatch): Session;
  /** The template a block uses: the one asked for if it is of that activity, else the activity's default. */
  templateFor(activity: ActivityId, template?: string): string;
  meta(gameId: string): GameMeta;
}

function loadRecipes(): Recipe[] {
  const dir = path.join(ROOT, 'recipes');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.yaml'))
    .sort()
    .map((f) => loadFile(RecipeSchema, `recipes/${f}`));
}

export function loadCatalog(lang: string): EventCatalog {
  const loaded = new Map<string, Loaded>();
  for (const gameId of listGameIds()) loaded.set(gameId, loadEvent(gameId, lang));
  const get = (gameId: string) => {
    const l = loaded.get(gameId);
    if (!l) throw new Error(`unknown game ${gameId}`);
    return l;
  };

  const games: GameSummary[] = [...loaded.values()].map(({ meta: m, material, count, seconds, buzzer }) => ({
    id: m.id,
    type: m.type,
    module: m.module,
    title: m.title,
    description: m.description,
    icon: m.icon,
    theme: m.theme,
    maxPlayers: m.maxPlayers,
    persona: m.persona,
    activity: activityOf(m),
    material,
    count,
    seconds,
    buzzer,
  }));

  const activities: ActivityInfo[] = ACTIVITIES.filter((t) => loaded.has(t.template)).map((t) => {
    const l = get(t.template);
    return {
      id: t.id,
      icon: t.icon,
      template: t.template,
      minPlayers: t.minPlayers,
      maxPlayers: l.meta.maxPlayers,
      count: { ...t.count, default: clamp(l.count, t.count) },
      seconds: { ...t.seconds, default: clamp(l.seconds, t.seconds) },
      buzzer: t.buzzer,
      timer: t.timer,
      judge: t.judge,
      worldBuilder: t.worldBuilder,
    };
  });

  const templateFor = (activity: ActivityId, template?: string) =>
    template && loaded.has(template) && activityOf(get(template).meta) === activity ? template : activityDef(activity).template;

  const recipes = loadRecipes();
  for (const r of recipes) for (const b of r.blocks) if (!activities.some((t) => t.id === b.activity)) throw new Error(`recipe ${r.id}: unknown activity ${b.activity}`);

  return {
    games,
    activities,
    recipes,
    create: (gameId, sessionId, deps) => get(gameId).make(sessionId, deps),
    createBlock(activity, template, sessionId, deps, patch) {
      const def = activityDef(activity);
      return get(templateFor(activity, template)).make(sessionId, deps, {
        count: patch.count ? clamp(patch.count, def.count) : undefined,
        seconds: def.timer && patch.timer === false ? 0 : patch.seconds ? clamp(patch.seconds, def.seconds) : undefined,
        buzzer: def.buzzer ? patch.buzzer : undefined,
        judge: def.judge ? patch.judge : undefined,
        tools: patch.tools,
        style: patch.style,
      });
    },
    templateFor,
    meta: (gameId) => get(gameId).meta,
  };
}
