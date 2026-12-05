// Builds what each screen may see. Private data goes only to its owner.
import { HERO_IDS, type HostView, type PlayerView, type PublicView } from '@app/shared';
import type { Room } from './room';

function publicView(room: Room): PublicView {
  const { world, game, lang, appName, theme } = room.deps;
  const scene = room.scene;
  const turnPlayer = room.turn ? room.players.find((p) => p.id === room.turn!.playerId) : undefined;
  return {
    appName,
    theme,
    lang: lang.code,
    roomId: room.id,
    phase: room.phase,
    worldTitle: world.title,
    intro: world.intro,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      hero: p.hero,
      heroName: p.hero ? world.heroes[p.hero].name : null,
      heroIcon: p.hero ? world.heroes[p.hero].icon : null,
      items: p.items.map((i) => world.items[i] ?? i),
      score: p.score,
      connected: p.connected,
    })),
    heroes: HERO_IDS.map((h) => ({
      id: h,
      name: world.heroes[h].name,
      description: world.heroes[h].description,
      icon: world.heroes[h].icon,
      takenBy: room.players.find((p) => p.hero === h)?.name ?? null,
    })),
    scene: scene
      ? {
          number: room.sceneIndex + 1,
          total: room.sceneCount,
          title: scene.title,
          goal: scene.goal,
          successes: room.successes,
          needed: game.rules.goalSuccesses,
        }
      : null,
    tide: { value: room.tide, limit: room.tideLimit },
    turn:
      room.turn && turnPlayer
        ? {
            turnId: room.turn.turnId,
            playerId: turnPlayer.id,
            playerName: turnPlayer.name,
            msLeft: Math.max(0, room.turn.endsAt - Date.now()),
            msTotal: game.rules.turnSeconds * 1000,
          }
        : null,
    lastRoll: room.lastRoll,
    log: room.log.slice(-20),
    result: room.result,
  };
}

export function hostView(room: Room, joinUrl: string): HostView {
  return { ...publicView(room), role: 'host', joinUrl };
}

export function playerView(room: Room, playerId: string): PlayerView {
  const p = room.player(playerId);
  return {
    ...publicView(room),
    role: 'player',
    you: { id: p.id, name: p.name, hero: p.hero },
    yourTurn: room.phase === 'acting' && room.turn?.playerId === playerId,
    ideas: room.scene?.ideas ?? [],
  };
}
