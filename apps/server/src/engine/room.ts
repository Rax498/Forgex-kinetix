// One live session. Holds the only game state and runs the turn loop.
import { randomUUID } from 'node:crypto';
import { fmt, type HeroId, type LogLine, type Phase, type RollInfo, type Ruling } from '@app/shared';
import { getRuling, type Llm, type RulingContext } from '../ai';
import type { Content } from '../content/load';
import { resolveRoll, rollDie, type Rng } from '../rules/dice';
import { applyEffects } from '../rules/effects';
import { tideLimit, tideLost } from '../rules/tide';

export class GameError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export interface RoomDeps extends Content {
  appName: string;
  theme: string;
  llm: Llm;
  aiTimeoutMs: number;
  onChange: (room: Room) => void;
  record: (roomId: string, entry: Record<string, unknown>) => void;
  rng?: Rng;
}

export interface PlayerState {
  id: string;
  name: string;
  hero: HeroId | null;
  items: string[];
  score: number;
  connected: boolean;
}

interface Turn {
  turnId: string;
  playerId: string;
  endsAt: number;
  retried: boolean;
}

const MAX_LOG = 50;

export class Room {
  readonly hostKey = randomUUID();
  phase: Phase = 'lobby';
  players: PlayerState[] = [];
  sceneIndex = -1;
  turnIndex = 0;
  successes = 0;
  tide = 0;
  flags = new Set<string>();
  lore = new Set<string>();
  npcAttitudes: Record<string, string> = {};
  turn: Turn | null = null;
  lastRoll: RollInfo | null = null;
  result: 'won' | 'lost' | null = null;
  log: LogLine[] = [];
  private seq = 0;
  private timer: NodeJS.Timeout | undefined;

  constructor(
    readonly id: string,
    readonly deps: RoomDeps,
  ) {}

  // ---------- derived ----------
  get sceneCount() {
    return Math.min(this.deps.game.playScenes, this.deps.world.scenes.length);
  }
  get scene() {
    return this.sceneIndex >= 0 ? this.deps.world.scenes[this.sceneIndex] : null;
  }
  get isFinalScene() {
    return this.sceneIndex === this.sceneCount - 1;
  }
  get tideLimit() {
    return tideLimit(this.players.length, this.deps.game.rules.tideExtra);
  }
  player(id: string): PlayerState {
    const p = this.players.find((x) => x.id === id);
    if (!p) throw new GameError('player_not_found');
    return p;
  }

  // ---------- lobby ----------
  join(name: string): PlayerState {
    if (this.phase !== 'lobby') throw new GameError('game_started');
    if (this.players.length >= this.deps.game.maxPlayers) throw new GameError('room_full');
    const p: PlayerState = { id: randomUUID(), name: name.trim(), hero: null, items: [], score: 0, connected: true };
    this.players.push(p);
    this.record({ t: 'join', playerId: p.id, name: p.name });
    this.changed();
    return p;
  }

  setConnected(playerId: string, connected: boolean): void {
    const p = this.players.find((x) => x.id === playerId);
    if (p && p.connected !== connected) {
      p.connected = connected;
      this.changed();
    }
  }

  pickHero(playerId: string, hero: HeroId): void {
    if (this.phase !== 'lobby') throw new GameError('game_started');
    const p = this.player(playerId);
    if (this.players.some((x) => x.hero === hero && x.id !== playerId)) throw new GameError('hero_taken');
    p.hero = hero;
    this.changed();
  }

  start(): void {
    if (this.phase !== 'lobby') throw new GameError('game_started');
    if (this.players.length === 0 || this.players.some((p) => !p.hero)) throw new GameError('need_heroes');
    this.record({ t: 'start', players: this.players.map((p) => ({ name: p.name, hero: p.hero })) });
    this.say(this.deps.world.intro);
    this.startScene(0);
  }

  // ---------- turns ----------
  skip(): void {
    if (!this.turn || (this.phase !== 'acting' && this.phase !== 'resolving')) return;
    this.say(this.line('skipped', { name: this.player(this.turn.playerId).name }), 'system');
    this.finishTurn();
  }

  async act(playerId: string, turnId: string, text: string, via: 'voice' | 'text'): Promise<void> {
    // Late or repeated actions are ignored.
    if (this.phase !== 'acting' || !this.turn || this.turn.turnId !== turnId) return;
    if (this.turn.playerId !== playerId) throw new GameError('not_your_turn');

    const actor = this.player(playerId);
    this.clearTimer();
    this.phase = 'resolving';
    this.say(this.line('action', { name: actor.name, text }), 'action');
    this.record({ t: 'act', turnId, playerId, text, via });
    this.changed();

    const { ruling, source } = await getRuling(
      this.deps.llm,
      this.rulingContext(actor, text),
      this.deps.aiTimeoutMs,
      this.line('safe'),
    );
    this.record({ t: 'ruling', turnId, source, ruling });

    // Turn was skipped while the AI was thinking: discard.
    if (this.phase !== 'resolving' || this.turn?.turnId !== turnId) return;
    this.applyRuling(actor, ruling);
  }

  private applyRuling(actor: PlayerState, ruling: Ruling): void {
    const { game } = this.deps;
    if (ruling.kind === 'impossible') {
      this.say(ruling.narration);
      if (this.turn && !this.turn.retried) {
        this.say(this.line('retry', { name: actor.name }), 'system');
        this.beginTurn(true); // same player, one retry
      } else {
        this.finishTurn();
      }
      return;
    }

    if (ruling.kind === 'auto') {
      applyEffects(this, actor, ruling.effects);
      this.say(ruling.narration);
      this.finishTurn();
      return;
    }

    const hero = game.heroes[actor.hero!];
    const r = resolveRoll({
      d20: rollDie(game.rules.dieSides, this.deps.rng),
      strong: hero.ability === ruling.ability,
      helped: false,
      difficulty: ruling.difficulty,
      rules: game.rules,
    });
    this.lastRoll = { id: this.seq, playerName: actor.name, ability: ruling.ability, ...r };
    this.record({ t: 'roll', ...this.lastRoll });

    const outcome = r.success ? ruling.onSuccess : ruling.onFailure;
    if (r.success) {
      this.successes++;
      actor.score += game.rules.successScore;
    } else {
      this.tide++;
    }
    applyEffects(this, actor, outcome.effects);
    this.say(outcome.narration);

    if (tideLost(this.tide, this.tideLimit)) return this.end('lost');
    if (this.isFinalScene && this.successes >= game.rules.goalSuccesses) {
      this.say(this.line('goal_met', { goal: this.scene!.goal }), 'system');
      return this.end('won');
    }
    this.finishTurn();
  }

  private startScene(index: number): void {
    this.sceneIndex = index;
    this.successes = 0;
    this.turnIndex = 0;
    const s = this.scene!;
    this.say(this.line('scene_start', { number: index + 1, title: s.title, situation: s.situation }));
    this.beginTurn();
  }

  private beginTurn(retry = false): void {
    if (this.turnIndex >= this.players.length) return this.endScene();
    const p = this.players[this.turnIndex];
    const ms = this.deps.game.rules.turnSeconds * 1000;
    const turnId = randomUUID();
    this.turn = { turnId, playerId: p.id, endsAt: Date.now() + ms, retried: retry };
    this.phase = 'acting';
    this.clearTimer();
    this.timer = setTimeout(() => this.hesitate(turnId), ms);
    this.changed();
  }

  private hesitate(turnId: string): void {
    if (this.phase !== 'acting' || this.turn?.turnId !== turnId) return;
    this.say(this.line('hesitate', { name: this.player(this.turn.playerId).name }));
    this.record({ t: 'timeout', turnId });
    this.finishTurn();
  }

  private finishTurn(): void {
    this.clearTimer();
    this.turn = null;
    this.turnIndex++;
    this.beginTurn();
  }

  private endScene(): void {
    const met = this.successes >= this.deps.game.rules.goalSuccesses;
    if (this.isFinalScene) return this.end(met ? 'won' : 'lost');
    if (met) {
      this.say(this.line('goal_met', { goal: this.scene!.goal }), 'system');
    } else {
      this.tide++;
      this.say(this.line('goal_missed'), 'system');
      if (tideLost(this.tide, this.tideLimit)) return this.end('lost');
    }
    this.startScene(this.sceneIndex + 1);
  }

  private end(result: 'won' | 'lost'): void {
    this.clearTimer();
    this.turn = null;
    this.phase = 'ended';
    this.result = result;
    this.say(this.line(result));
    this.record({ t: 'end', result, tide: this.tide, scores: this.players.map((p) => [p.name, p.score]) });
    this.changed();
  }

  // ---------- helpers ----------
  private rulingContext(actor: PlayerState, words: string): RulingContext {
    const { world, game, lang } = this.deps;
    const s = this.scene!;
    return {
      languageLine: lang.aiLanguageLine,
      worldTitle: world.title,
      scene: { title: s.title, goal: s.goal, situation: s.situation },
      actor: {
        name: actor.name,
        hero: actor.hero!,
        heroName: world.heroes[actor.hero!].name,
        strongAbility: game.heroes[actor.hero!].ability,
        items: actor.items,
      },
      party: this.players.map((p) => ({ name: p.name, heroName: p.hero ? world.heroes[p.hero].name : '' })),
      progress: {
        successes: this.successes,
        needed: game.rules.goalSuccesses,
        tide: this.tide,
        tideLimit: this.tideLimit,
        finalScene: this.isFinalScene,
      },
      flags: [...this.flags],
      words,
      known: {
        items: Object.keys(world.items),
        flags: Object.keys(world.flags),
        npcs: Object.keys(world.npcs),
        lore: Object.keys(world.lore),
      },
    };
  }

  private line(key: string, vars?: Record<string, string | number>): string {
    return fmt(this.deps.lang.lines[key] ?? key, vars);
  }

  private say(text: string, kind: LogLine['kind'] = 'narration'): void {
    this.log.push({ id: this.seq++, kind, text });
    if (this.log.length > MAX_LOG) this.log.shift();
    this.record({ t: 'say', kind, text });
  }

  private record(entry: Record<string, unknown>): void {
    this.deps.record(this.id, entry);
  }

  private changed(): void {
    this.deps.onChange(this);
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
  }
}
