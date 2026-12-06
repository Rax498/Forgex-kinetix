// Quest event: heroes, scenes, d20 rolls, tide. The AI rules on each action and narrates.
import {
  HERO_IDS,
  type GameMeta,
  type HeroId,
  type Intent,
  type PlayerPublic,
  type QuestGame,
  type QuestHostView,
  type QuestPlayerView,
  type QuestView,
  type RollInfo,
  type Ruling,
  type World,
} from '@app/shared';
import { GameError, Session, type BasePlayer, type SessionDeps } from '../../engine/session';
import { ruleTask, type RulingContext } from './ai';
import { applyEffects, resolveRoll, rollDie, tideLimit, tideLost } from './rules';
import { buildWorldTask } from './world';

export interface QuestPlayer extends BasePlayer {
  hero: HeroId | null;
  items: string[];
}

export class QuestSession extends Session<QuestPlayer> {
  sceneIndex = -1;
  turnIndex = 0;
  successes = 0;
  tide = 0;
  flags = new Set<string>();
  lore = new Set<string>();
  npcAttitudes: Record<string, string> = {};
  lastRoll: RollInfo | null = null;
  /** One retry after an impossible action. */
  private retried = false;

  constructor(
    id: string,
    readonly game: QuestGame,
    /** The hand-written world, or one the world builder wrote from the organiser's prompt. */
    public world: World,
    deps: SessionDeps,
  ) {
    super(id, game as GameMeta, deps);
  }

  // ---------- derived ----------
  get sceneCount() {
    return Math.min(this.game.playScenes, this.world.scenes.length);
  }
  get scene() {
    return this.sceneIndex >= 0 ? this.world.scenes[this.sceneIndex] : null;
  }
  get isFinalScene() {
    return this.sceneIndex === this.sceneCount - 1;
  }
  get tideLimit() {
    return tideLimit(this.players.length, this.game.rules.tideExtra);
  }

  // ---------- setup ----------
  protected createPlayer(base: BasePlayer): QuestPlayer {
    return { ...base, hero: null, items: [] };
  }

  /** Empty prompt: the world from worlds/<id>/<lang>.yaml. A prompt: the world builder writes a new world. */
  async prepare(prompt?: string): Promise<void> {
    if (prompt?.trim()) {
      this.phase = 'preparing';
      this.changed();
      this.record({ t: 'prepare', worldPrompt: true });
      this.world = await this.ai(buildWorldTask(prompt, this.game.playScenes, this.deps.lang, this.world));
      if (this.phase === 'ended') return;
    }
    this.phase = 'lobby';
    this.changed();
  }

  handlePlayer(playerId: string, intent: Intent): void {
    if (intent.type !== 'pickHero') throw new GameError('bad_intent');
    if (this.phase !== 'lobby' && this.phase !== 'preparing') throw new GameError('game_started');
    const hero = HERO_IDS.find((h) => h === intent.hero);
    if (!hero) throw new GameError('bad_intent');
    const p = this.player(playerId);
    if (this.players.some((x) => x.hero === hero && x.id !== playerId)) throw new GameError('hero_taken');
    p.hero = hero;
    this.changed();
  }

  /** Custom events: fewer scenes, or less time per turn (before the start only). */
  adjust(change: { count?: number; seconds?: number }): void {
    if (this.phase !== 'lobby') return;
    if (change.count) this.game.playScenes = Math.max(1, change.count);
    if (change.seconds) this.game.rules.turnSeconds = change.seconds;
  }

  /** Custom events have no hero-picking lobby: give each person without a hero the next free one. */
  autoHeroes(): void {
    for (const p of this.players) {
      if (p.hero) continue;
      const free = HERO_IDS.find((h) => !this.players.some((x) => x.hero === h));
      if (free) p.hero = free;
    }
  }

  start(): void {
    if (this.phase !== 'lobby') throw new GameError('game_started');
    if (this.players.length === 0 || this.players.some((p) => !p.hero)) throw new GameError('need_heroes');
    this.record({ t: 'start', players: this.players.map((p) => ({ name: p.name, hero: p.hero })) });
    this.say(this.world.intro);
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
    if (this.phase !== 'acting' || !this.isCurrentTurn(turnId)) return;
    if (this.turn!.playerId !== playerId) throw new GameError('not_your_turn');

    const actor = this.player(playerId);
    this.clearTimer();
    this.phase = 'resolving';
    this.say(this.line('action', { name: actor.name, text }), 'action');
    this.record({ t: 'act', turnId, playerId, text, via });
    this.changed();

    const ruling = await this.ai(ruleTask(this.rulingContext(actor, text), this.deps.lang, this.line('safe')));
    this.record({ t: 'ruling', turnId, ruling });

    // Turn was skipped or the game ended while the AI was thinking: discard.
    if (this.phase !== 'resolving' || !this.isCurrentTurn(turnId)) return;
    this.applyRuling(actor, ruling);
  }

  private applyRuling(actor: QuestPlayer, ruling: Ruling): void {
    const { rules, heroes } = this.game;
    if (ruling.kind === 'impossible') {
      this.say(ruling.narration);
      if (!this.retried) {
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

    const r = resolveRoll({
      d20: rollDie(rules.dieSides, this.deps.rng),
      strong: heroes[actor.hero!].ability === ruling.ability,
      helped: false,
      difficulty: ruling.difficulty,
      rules,
    });
    this.lastRoll = { id: this.nextId(), playerName: actor.name, ability: ruling.ability, ...r };
    this.record({ t: 'roll', ...this.lastRoll });

    const outcome = r.success ? ruling.onSuccess : ruling.onFailure;
    if (r.success) {
      this.successes++;
      actor.score += rules.successScore;
    } else {
      this.tide++;
    }
    applyEffects(this, actor, outcome.effects);
    this.say(outcome.narration);

    if (tideLost(this.tide, this.tideLimit)) return this.finish('lost');
    if (this.isFinalScene && this.successes >= rules.goalSuccesses) {
      this.say(this.line('goal_met', { goal: this.scene!.goal }), 'system');
      return this.finish('won');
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
    this.retried = retry;
    this.phase = 'acting';
    this.startTurn(this.players[this.turnIndex].id, this.game.rules.turnSeconds, (turnId) => this.hesitate(turnId));
    this.changed();
  }

  private hesitate(turnId: string): void {
    if (this.phase !== 'acting' || !this.isCurrentTurn(turnId)) return;
    this.say(this.line('hesitate', { name: this.player(this.turn!.playerId).name }));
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
    const met = this.successes >= this.game.rules.goalSuccesses;
    if (this.isFinalScene) return this.finish(met ? 'won' : 'lost');
    if (met) {
      this.say(this.line('goal_met', { goal: this.scene!.goal }), 'system');
    } else {
      this.tide++;
      this.say(this.line('goal_missed'), 'system');
      if (tideLost(this.tide, this.tideLimit)) return this.finish('lost');
    }
    this.startScene(this.sceneIndex + 1);
  }

  private rulingContext(actor: QuestPlayer, words: string): RulingContext {
    const { world, game } = this;
    const s = this.scene!;
    return {
      languageLine: this.deps.lang.aiLanguageLine,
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

  // ---------- views ----------
  protected publicPlayer(p: QuestPlayer): PlayerPublic {
    const hero = p.hero ? this.world.heroes[p.hero] : null;
    return {
      ...super.publicPlayer(p),
      icon: hero?.icon ?? null,
      roleName: hero?.name ?? null,
      items: p.items.map((i) => this.world.items[i] ?? i),
    };
  }

  private questView(): QuestView {
    const s = this.scene;
    return {
      ...this.baseView(),
      kind: 'quest',
      title: this.world.title,
      intro: this.world.intro,
      heroes: HERO_IDS.map((h) => ({
        id: h,
        name: this.world.heroes[h].name,
        description: this.world.heroes[h].description,
        icon: this.world.heroes[h].icon,
        takenBy: this.players.find((p) => p.hero === h)?.name ?? null,
      })),
      scene: s
        ? {
            number: this.sceneIndex + 1,
            total: this.sceneCount,
            title: s.title,
            goal: s.goal,
            successes: this.successes,
            needed: this.game.rules.goalSuccesses,
          }
        : null,
      tide: { value: this.tide, limit: this.tideLimit },
      lastRoll: this.lastRoll,
    };
  }

  hostView(joinUrl: string): QuestHostView {
    return { ...this.questView(), role: 'host', joinUrl };
  }

  playerView(playerId: string): QuestPlayerView {
    const p = this.player(playerId);
    return {
      ...this.questView(),
      role: 'player',
      you: { id: p.id, name: p.name },
      hero: p.hero,
      yourTurn: this.phase === 'acting' && this.turn?.playerId === playerId,
      ideas: this.scene?.ideas ?? [],
    };
  }
}
