// Base for every live session (any event type): players, joining, log, timers, end, AI status.
// Each event type (events/quest, events/talk) extends it with its own flow and views.
import { randomUUID } from 'node:crypto';
import {
  fmt,
  type AiStatus,
  type BaseView,
  type GameMeta,
  type HostView,
  type Intent,
  type Language,
  type LogLine,
  type PlayerPublic,
  type PlayerView,
  type Result,
  type TurnInfo,
} from '@app/shared';
import { runTask, type AiTask, type Llm } from '../ai';

export class GameError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export type Rng = () => number;

export interface SessionDeps {
  appName: string;
  lang: Language;
  llm: Llm;
  aiTimeoutMs: number;
  /** Overrides the game's theme (THEME= in .env). */
  theme?: string;
  onChange: (session: Session) => void;
  record: (sessionId: string, entry: Record<string, unknown>) => void;
  rng?: Rng;
}

export interface BasePlayer {
  id: string;
  name: string;
  connected: boolean;
  score: number;
}

export interface Turn {
  turnId: string;
  playerId: string;
  endsAt: number;
  msTotal: number;
}

const MAX_LOG = 50;

export abstract class Session<P extends BasePlayer = BasePlayer> {
  readonly hostKey = randomUUID();
  /** 'preparing' -> 'lobby' -> event phases -> 'ended'. */
  phase = 'preparing';
  players: P[] = [];
  turn: Turn | null = null;
  log: LogLine[] = [];
  result: Result | null = null;
  aiStatus: AiStatus = 'ok';
  /** Hey Koala voice call: a per-session secret in the webhook and tool URLs. */
  voiceSecret: string | null = null;
  /** Log id of the last line handed to the voice agent. */
  private voiceSpokenId = -1;
  private seq = 0;
  private timer: NodeJS.Timeout | undefined;

  constructor(
    readonly id: string,
    readonly meta: GameMeta,
    readonly deps: SessionDeps,
  ) {}

  // ---------- each event type implements ----------
  /** Builds the content (usually with AI), then moves to 'lobby'. Players may join meanwhile. */
  abstract prepare(prompt?: string): Promise<void>;
  abstract start(): void;
  abstract hostView(joinUrl: string): HostView;
  abstract playerView(playerId: string): PlayerView;
  /** An answer or action for the current turn (from the player's phone or the host's Speak button). */
  abstract act(playerId: string, turnId: string, text: string, via: 'voice' | 'text'): Promise<void>;
  /** Host pressed Skip: move past the current turn. */
  abstract skip(): void;
  protected abstract createPlayer(base: BasePlayer): P;
  /** Called on End game before the session closes. */
  protected onStop(): void {}

  /** Event-specific player intents (e.g. pickHero). */
  handlePlayer(_playerId: string, _intent: Intent): void {
    throw new GameError('bad_intent');
  }

  // ---------- common actions ----------
  join(name: string): P {
    if (this.phase !== 'preparing' && this.phase !== 'lobby') throw new GameError('game_started');
    if (this.players.length >= this.meta.maxPlayers) throw new GameError('room_full');
    const p = this.createPlayer({ id: randomUUID(), name: name.trim(), connected: true, score: 0 });
    this.players.push(p);
    this.record({ t: 'join', playerId: p.id, name: p.name });
    this.changed();
    return p;
  }

  player(id: string): P {
    const p = this.players.find((x) => x.id === id);
    if (!p) throw new GameError('player_not_found');
    return p;
  }

  setConnected(playerId: string, connected: boolean): void {
    const p = this.players.find((x) => x.id === playerId);
    if (p && p.connected !== connected) {
      p.connected = connected;
      this.changed();
    }
  }

  /** Host pressed End game. */
  stop(): void {
    if (this.phase === 'ended') return;
    this.onStop();
    this.finish('stopped');
  }

  /**
   * What the voice agent should say now: every new host line since the last call (answers people
   * gave are left out), plus whose turn it is. Marks them as spoken.
   */
  takeVoiceText(opts: { latestOnly?: boolean } = {}): string {
    let fresh = this.log.filter((l) => l.id > this.voiceSpokenId && l.kind !== 'action');
    // Joining mid-session: only the latest line (the current situation), not everything so far.
    if (opts.latestOnly) fresh = fresh.slice(-1);
    this.voiceSpokenId = this.log.at(-1)?.id ?? this.voiceSpokenId;
    const parts = fresh.map((l) => l.text);
    if (this.turn && this.phase !== 'ended') {
      const next = this.line('voice_turn', { name: this.player(this.turn.playerId).name });
      if (!parts.some((p) => p.includes(this.player(this.turn!.playerId).name))) parts.push(next);
    }
    return parts.join(' ');
  }

  // ---------- helpers for event types ----------
  protected finish(result: Result): void {
    this.clearTimer();
    this.turn = null;
    this.phase = 'ended';
    this.result = result;
    this.say(this.line(result));
    this.record({ t: 'end', result, scores: this.players.map((p) => [p.name, p.score]) });
    this.changed();
  }

  /** Runs an AI task and keeps aiStatus up to date. Throws only if the task has no fallback. */
  protected async ai<T>(task: AiTask<T>): Promise<T> {
    try {
      const { value, source } = await runTask(this.deps.llm, task, this.deps.aiTimeoutMs);
      this.aiStatus = source === 'fallback' ? 'offline' : 'ok';
      this.record({ t: 'ai', task: task.name, source });
      return value;
    } catch (err) {
      this.aiStatus = 'offline';
      throw err;
    }
  }

  /** Starts a turn for a player, with a timer that calls onTimeout. */
  protected startTurn(playerId: string, seconds: number, onTimeout: (turnId: string) => void): string {
    const turnId = randomUUID();
    const msTotal = seconds * 1000;
    this.turn = { turnId, playerId, endsAt: Date.now() + msTotal, msTotal };
    this.setTimer(msTotal, () => onTimeout(turnId));
    return turnId;
  }

  protected isCurrentTurn(turnId: string): boolean {
    return this.turn?.turnId === turnId;
  }

  protected baseView(): BaseView {
    return {
      appName: this.deps.appName,
      theme: this.deps.theme || this.meta.theme,
      lang: this.deps.lang.code,
      roomId: this.id,
      gameId: this.meta.id,
      title: this.meta.title,
      phase: this.phase,
      players: this.players.map((p) => this.publicPlayer(p)),
      turn: this.turnInfo(),
      log: this.log.slice(-20),
      result: this.result,
      aiStatus: this.aiStatus,
    };
  }

  /** How a player appears to everyone. Events with roles override this. */
  protected publicPlayer(p: P): PlayerPublic {
    return { id: p.id, name: p.name, connected: p.connected, score: p.score, icon: null, roleName: null, items: [] };
  }

  private turnInfo(): TurnInfo | null {
    if (!this.turn) return null;
    const p = this.players.find((x) => x.id === this.turn!.playerId);
    if (!p) return null;
    return {
      turnId: this.turn.turnId,
      playerId: p.id,
      playerName: p.name,
      msLeft: Math.max(0, this.turn.endsAt - Date.now()),
      msTotal: this.turn.msTotal,
    };
  }

  protected line(key: string, vars?: Record<string, string | number>): string {
    return fmt(this.deps.lang.lines[key] ?? key, vars);
  }

  protected say(text: string, kind: LogLine['kind'] = 'narration'): void {
    this.log.push({ id: this.seq++, kind, text });
    if (this.log.length > MAX_LOG) this.log.shift();
    this.record({ t: 'say', kind, text });
  }

  /** Increasing number, e.g. to tell dice rolls apart in the UI. */
  protected nextId(): number {
    return this.seq;
  }

  protected record(entry: Record<string, unknown>): void {
    this.deps.record(this.id, entry);
  }

  protected changed(): void {
    this.deps.onChange(this);
  }

  protected setTimer(ms: number, fn: () => void): void {
    this.clearTimer();
    this.timer = setTimeout(fn, ms);
  }

  protected clearTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
  }
}
