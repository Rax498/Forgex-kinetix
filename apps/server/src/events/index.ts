// All event types. Adding one: a folder here with its session, and a case in loadEvent().
import {
  AuctionContentSchema,
  AuctionGameSchema,
  GameMetaSchema,
  QuestGameSchema,
  TalkContentSchema,
  TalkGameSchema,
  WorldSchema,
  type GameSummary,
} from '@app/shared';
import { contentFile, listGameIds, loadFile } from '../content/load';
import type { Session, SessionDeps } from '../engine/session';
import { AuctionSession } from './auction/session';
import { QuestSession } from './quest/session';
import { TalkSession } from './talk/session';

/** Loads and checks every file a game needs, and returns a factory for its sessions. */
function loadEvent(gameId: string, lang: string): (id: string, deps: SessionDeps) => Session {
  const meta = loadFile(GameMetaSchema, `games/${gameId}/game.yaml`);
  switch (meta.type) {
    case 'quest': {
      const game = loadFile(QuestGameSchema, `games/${gameId}/game.yaml`);
      const world = loadFile(WorldSchema, contentFile(`worlds/${game.world}`, lang));
      return (id, deps) => new QuestSession(id, game, world, deps);
    }
    case 'talk': {
      const game = loadFile(TalkGameSchema, `games/${gameId}/game.yaml`);
      const content = loadFile(TalkContentSchema, contentFile(`games/${gameId}`, lang));
      return (id, deps) => new TalkSession(id, game, content, deps);
    }
    case 'auction': {
      const game = loadFile(AuctionGameSchema, `games/${gameId}/game.yaml`);
      const content = loadFile(AuctionContentSchema, contentFile(`games/${gameId}`, lang));
      return (id, deps) => new AuctionSession(id, game, content, deps);
    }
  }
}

export interface EventCatalog {
  games: GameSummary[];
  create(gameId: string, sessionId: string, deps: SessionDeps): Session;
}

/** Loads every game under games/ once at startup; a bad file stops the server. */
export function loadCatalog(lang: string): EventCatalog {
  const factories = new Map<string, (id: string, deps: SessionDeps) => Session>();
  const games: GameSummary[] = [];
  for (const gameId of listGameIds()) {
    factories.set(gameId, loadEvent(gameId, lang));
    const m = loadFile(GameMetaSchema, `games/${gameId}/game.yaml`);
    games.push({ id: m.id, type: m.type, module: m.module, title: m.title, description: m.description, icon: m.icon, theme: m.theme, maxPlayers: m.maxPlayers });
  }
  return {
    games,
    create(gameId, sessionId, deps) {
      const make = factories.get(gameId);
      if (!make) throw new Error(`unknown game ${gameId}`);
      return make(sessionId, deps);
    },
  };
}
