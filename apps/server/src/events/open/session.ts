// Flexible host: runs a part with exactly the host tools the organiser chose. With no tools it is the open
// floor (just the host). People talk to the host at any time; the host replies and may ask for tool actions
// (give a turn, start a timer, open buzzers, give points, toss a coin, roll a die, open a poll, end the part).
// Code checks every action against the chosen tools and runs it; results come back to the host as events.
import { randomUUID } from 'node:crypto';
import type { GameMeta, HostToolId, Intent, OpenContent, OpenGame, OpenHostView, OpenMessage, OpenPlayerView, OpenView } from '@app/shared';
import { ANSWER_GRACE_MS, GameError, Session, type BasePlayer, type SessionDeps } from '../../engine/session';
import { ACTION_TOOL, hostTurnTask, reportTask, worldTask, type HostAction } from './ai';

/** Events waiting for the host; more than this and the oldest waiting messages are dropped. */
const MAX_QUEUE = 6;
const SHOWN = 14;
const POLL_MS = 20_000;
/** Tool results the host may react to in a row without anyone speaking (stops endless loops). */
const MAX_CHAIN = 4;

interface Pending {
  kind: 'msg' | 'sys';
  text: string;
}

export class OpenSession extends Session<BasePlayer> {
  messages: OpenMessage[] = [];
  replies = 0;
  replying = false;
  buzz: { id: string; question: string; tried: Set<string> } | null = null;
  poll: { id: string; question: string; options: string[]; votes: Map<string, number>; endsAt: number } | null = null;
  clock: { opensAt: number; endsAt: number; msTotal: number } | null = null;
  random: { kind: 'toss' | 'dice'; result: string; n: number } | null = null;
  report: string | null = null;
  private queue: Pending[] = [];
  private notes = '';
  private msgId = 0;
  private chain = 0;
  private randomN = 0;
  private pollTimer: NodeJS.Timeout | undefined;
  private ending = false;

  constructor(
    id: string,
    readonly game: OpenGame,
    readonly content: OpenContent,
    deps: SessionDeps,
  ) {
    super(id, game as GameMeta, deps);
  }

  get tools(): HostToolId[] {
    return this.game.tools;
  }
  private has(t: HostToolId): boolean {
    return this.game.tools.includes(t);
  }

  get openFloor(): boolean {
    return this.phase === 'open';
  }

  protected createPlayer(base: BasePlayer): BasePlayer {
    return base;
  }

  /** The organiser's prompt (theme, facts, topic). With the world builder on, the AI turns it into a world first. */
  async prepare(notes?: string): Promise<void> {
    this.notes = notes?.trim() || this.content.material;
    this.record({ t: 'prepare', notes: !!this.notes, tools: this.game.tools });
    if (this.has('worldbuilder') && this.notes) {
      this.phase = 'preparing';
      this.changed();
      const world = await this.ai(worldTask(this.notes, this.deps.lang));
      if (this.phase === 'ended') return;
      this.notes = `${this.notes}\n\nThe world (written for this part):\n${world}`;
    }
    this.phase = 'lobby';
    this.changed();
  }

  adjust(change: { count?: number }): void {
    if (this.phase === 'lobby' && change.count) this.game.replies = Math.max(1, change.count);
  }

  start(): void {
    if (this.phase !== 'lobby') throw new GameError('game_started');
    if (this.players.length === 0) throw new GameError('need_players');
    this.phase = 'open';
    this.record({ t: 'start', players: this.players.map((p) => p.name), tools: this.game.tools });
    if (!this.game.tools.length && !this.game.style) {
      // Open floor: the host opens with a fixed line (fast) and waits for the room.
      this.say(this.line('open_start'));
      this.changed();
      return;
    }
    // With tools or a starting point, the host opens the part itself (it may give a turn, ask a question...).
    this.enqueue({ kind: 'sys', text: this.line('open_ev_start') });
  }

  // ---------- input from the room ----------
  /** A message from a phone (or voice / the laptop's Speak button: playerId ''). The turn id is not used. */
  async act(playerId: string, _turnId: string, text: string, via: 'voice' | 'text'): Promise<void> {
    if (this.phase !== 'open') return;
    const name = playerId ? this.player(playerId).name : this.line('open_someone');
    const clean = text.trim().slice(0, 300);
    if (!clean) return;
    this.push(name, clean);
    this.record({ t: 'message', playerId, text: clean, via });
    // The person whose turn it is answers: their turn (and its timer) ends with the answer.
    const answering = !!this.turn && (this.turn.playerId === playerId || (!playerId && via === 'voice'));
    if (answering) {
      this.turn = null;
      this.clearTimer();
    }
    this.chain = 0;
    await this.enqueue({ kind: 'msg', text: `${name}${answering ? ' (answering)' : ''}: ${clean}` });
  }

  handlePlayer(playerId: string, intent: Intent): void {
    if (this.phase !== 'open') return;
    const p = this.player(playerId);
    if (intent.type === 'buzz') {
      if (!this.buzz || this.buzz.id !== intent.buzzId) return; // late
      if (this.buzz.tried.has(playerId)) throw new GameError('already_buzzed');
      this.buzz.tried.add(playerId);
      const question = this.buzz.question;
      this.buzz = null;
      this.giveTurn(p);
      this.sysLine(this.line('buzz_first', { name: p.name }));
      void this.enqueue({ kind: 'sys', text: this.line('open_ev_buzz', { name: p.name, question }) });
      return;
    }
    if (intent.type === 'vote') {
      if (!this.poll || this.poll.id !== intent.pollId || intent.option >= this.poll.options.length) return;
      this.poll.votes.set(playerId, intent.option);
      this.changed();
      if (this.players.filter((x) => x.connected).every((x) => this.poll!.votes.has(x.id))) this.closePoll();
      return;
    }
    throw new GameError('bad_intent');
  }

  /** The laptop runs a tool by hand (coin toss, dice). */
  handleHost(intent: Intent): void {
    if (intent.type !== 'hostTool' || this.phase !== 'open' || !this.has(intent.tool)) throw new GameError('bad_intent');
    this.run({ tool: intent.tool, target: '', seconds: 0, question: '', options: [], points: 0, sides: 6 });
  }

  // ---------- the host ----------
  private enqueue(p: Pending): Promise<void> {
    this.queue.push(p);
    if (this.queue.length > MAX_QUEUE) this.queue.splice(this.queue.findIndex((x) => x.kind === 'msg'), 1);
    this.changed();
    return this.work();
  }

  /** Handles waiting events one at a time: the host replies, then its actions run. */
  private async work(): Promise<void> {
    if (this.replying) return;
    this.replying = true;
    while (this.queue.length && this.phase === 'open') {
      const ev = this.queue.shift()!;
      if (ev.kind === 'sys' && ++this.chain > MAX_CHAIN) continue;
      this.changed();
      const reply = await this.ai(
        hostTurnTask({
          tools: this.game.tools,
          style: this.game.style,
          notes: this.notes,
          state: this.stateLine(),
          recent: this.messages.slice(-10).map((x) => `${x.name ?? 'Host'}: ${x.text}`),
          event: ev.text,
          lang: this.deps.lang,
          fallback: this.line('open_fallback', { name: this.line('open_someone') }),
        }),
      );
      if (this.phase !== 'open') break;
      this.push(null, reply.say);
      this.say(reply.say);
      this.replies++;
      for (const a of reply.actions) this.run(a);
      if (this.ending || this.replies >= this.game.replies) {
        this.replying = false;
        return this.end();
      }
    }
    this.replying = false;
    this.changed();
  }

  /** Runs one host action, if its tool was chosen. Unknown or not-chosen tools are ignored. */
  private run(a: HostAction): void {
    const need = ACTION_TOOL[a.tool];
    if (need === undefined || (need && !this.has(need))) return void this.record({ t: 'refused', tool: a.tool });
    this.record({ t: 'tool', ...a });
    switch (a.tool) {
      case 'turn': {
        const p = this.find(a.target);
        if (p) this.giveTurn(p);
        break;
      }
      case 'timer': {
        const ms = Math.min(120, Math.max(5, Math.round(a.seconds) || 30)) * 1000;
        // The clock starts when the host has finished saying this reply.
        const opensAt = this.speechDone();
        const wait = opensAt + ms + ANSWER_GRACE_MS - Date.now();
        if (this.turn) {
          const turn = this.turn;
          this.turn = { ...turn, opensAt, endsAt: opensAt + ms, msTotal: ms };
          this.setTimer(wait, () => this.timeUp(turn.turnId));
        } else {
          this.clock = { opensAt, endsAt: opensAt + ms, msTotal: ms };
          this.setTimer(wait, () => this.timeUp(null));
        }
        break;
      }
      case 'buzzer': {
        const question = a.question.trim().slice(0, 300);
        if (question) this.buzz = { id: randomUUID(), question, tried: new Set() };
        break;
      }
      case 'points': {
        const p = this.find(a.target);
        if (p) p.score += Math.min(10, Math.max(-5, Math.round(a.points) || 0));
        break;
      }
      case 'toss': {
        const result = this.line(this.rng() < 0.5 ? 'open_heads' : 'open_tails');
        this.random = { kind: 'toss', result, n: ++this.randomN };
        this.sysLine(this.line('open_toss', { result }));
        void this.enqueue({ kind: 'sys', text: this.line('open_ev_toss', { result }) });
        break;
      }
      case 'dice': {
        const sides = a.sides === 20 ? 20 : 6;
        const n = 1 + Math.floor(this.rng() * sides);
        this.random = { kind: 'dice', result: `${n} / d${sides}`, n: ++this.randomN };
        this.sysLine(this.line('open_dice', { n, sides }));
        void this.enqueue({ kind: 'sys', text: this.line('open_ev_dice', { n, sides }) });
        break;
      }
      case 'poll': {
        const options = a.options.map((o) => String(o).trim().slice(0, 60)).filter(Boolean).slice(0, 4);
        const question = a.question.trim().slice(0, 200);
        if (!question || options.length < 2) break;
        clearTimeout(this.pollTimer);
        this.poll = { id: randomUUID(), question, options, votes: new Map(), endsAt: Date.now() + POLL_MS };
        this.pollTimer = setTimeout(() => this.closePoll(), POLL_MS);
        break;
      }
      case 'end':
        this.ending = true;
        break;
    }
    this.changed();
  }

  private giveTurn(p: BasePlayer): void {
    this.clearTimer();
    this.clock = null;
    this.turn = { turnId: randomUUID(), playerId: p.id, opensAt: 0, endsAt: 0, msTotal: 0 };
    this.changed();
  }

  private timeUp(turnId: string | null): void {
    if (this.phase !== 'open') return;
    if (turnId && this.turn?.turnId !== turnId) return;
    const name = this.turn ? this.player(this.turn.playerId).name : null;
    this.turn = null;
    this.clock = null;
    this.sysLine(this.line('open_timeup'));
    void this.enqueue({ kind: 'sys', text: name ? this.line('open_ev_timeup_for', { name }) : this.line('open_ev_timeup') });
  }

  private closePoll(): void {
    if (!this.poll) return;
    clearTimeout(this.pollTimer);
    const { question, options, votes } = this.poll;
    const counts = options.map((_, i) => [...votes.values()].filter((v) => v === i).length);
    const results = options.map((o, i) => `${o}: ${counts[i]}`).join(', ');
    this.poll = null;
    this.sysLine(this.line('open_poll_result', { question, results }));
    void this.enqueue({ kind: 'sys', text: this.line('open_ev_poll', { question, results }) });
  }

  /** Ends the part; with the report tool, the host first writes a short summary. */
  private async end(): Promise<void> {
    if (this.phase !== 'open') return;
    this.cleanup();
    if (this.has('report')) {
      this.phase = 'reporting';
      this.changed();
      const facts = [
        `Scores: ${this.scoreList() || 'none'}`,
        ...this.messages.slice(-30).map((m) => `${m.name ?? 'Host'}: ${m.text}`),
      ].join('\n');
      this.report = await this.ai(reportTask(facts, this.deps.lang, this.line('open_report_fallback', { scores: this.scoreList() || '-' })));
      if (this.phase !== 'reporting') return;
    }
    this.finish('done');
  }

  /** Host pressed Skip: the part ends. */
  skip(): void {
    if (this.phase === 'open') void this.end();
  }

  protected onStop(): void {
    this.cleanup();
  }

  private cleanup(): void {
    clearTimeout(this.pollTimer);
    this.clearTimer();
    this.queue = [];
    this.buzz = null;
    this.poll = null;
    this.clock = null;
    this.turn = null;
  }

  // ---------- helpers ----------
  private rng(): number {
    return (this.deps.rng ?? Math.random)();
  }

  /** A person by name, as the host wrote it (exact, then first-word match). */
  private find(name: string): BasePlayer | undefined {
    const n = name.trim().toLowerCase();
    if (!n) return undefined;
    return this.players.find((p) => p.name.toLowerCase() === n) ?? this.players.find((p) => p.name.toLowerCase().split(/\s+/)[0] === n.split(/\s+/)[0]);
  }

  private scoreList(): string {
    return this.has('scoreboard') ? this.players.map((p) => `${p.name} ${p.score}`).join(', ') : '';
  }

  /** What the host needs to know about the room right now. */
  private stateLine(): string {
    const parts = [`people here: ${this.players.filter((p) => p.connected).map((p) => p.name).join(', ') || 'nobody yet'}`];
    if (this.turn) parts.push(`it is ${this.player(this.turn.playerId).name}'s turn`);
    if (this.buzz) parts.push(`buzzers are open for: ${this.buzz.question}`);
    if (this.poll) parts.push(`a poll is open: ${this.poll.question}`);
    if (this.has('scoreboard')) parts.push(`scores: ${this.scoreList()}`);
    parts.push(`host replies so far: ${this.replies} of at most ${this.game.replies}`);
    return parts.join('; ');
  }

  private push(name: string | null, text: string): void {
    this.messages.push({ id: this.msgId++, name, text });
    if (this.messages.length > 60) this.messages.shift();
  }

  /** A line from code (tool results): shown in the chat as the host's, said aloud. */
  private sysLine(text: string): void {
    this.push(null, text);
    this.say(text, 'system');
  }

  private view(): OpenView {
    const now = Date.now();
    return {
      ...this.baseView(),
      kind: 'open',
      messages: this.messages.slice(-SHOWN),
      replying: this.replying,
      replies: { done: this.replies, total: this.game.replies },
      tools: this.game.tools,
      scores: this.has('scoreboard') ? [...this.players].sort((a, b) => b.score - a.score).map((p) => ({ id: p.id, name: p.name, score: p.score })) : null,
      buzz: this.buzz ? { id: this.buzz.id, question: this.buzz.question, tried: this.players.filter((p) => this.buzz!.tried.has(p.id)).map((p) => p.name) } : null,
      poll: this.poll
        ? {
            id: this.poll.id,
            question: this.poll.question,
            options: this.poll.options,
            counts: this.poll.options.map((_, i) => [...this.poll!.votes.values()].filter((v) => v === i).length),
            msLeft: Math.max(0, this.poll.endsAt - now),
            msTotal: POLL_MS,
          }
        : null,
      clock: this.clock ? { msLeft: Math.max(0, this.clock.endsAt - now), msTotal: this.clock.msTotal, msToOpen: Math.max(0, this.clock.opensAt - now) } : null,
      random: this.random,
      report: this.report,
    };
  }

  hostView(joinUrl: string): OpenHostView {
    return { ...this.view(), role: 'host', joinUrl };
  }

  playerView(playerId: string): OpenPlayerView {
    const p = this.player(playerId);
    return {
      ...this.view(),
      role: 'player',
      you: { id: p.id, name: p.name },
      yourTurn: this.turn?.playerId === playerId,
      canSend: this.phase === 'open',
      canBuzz: !!this.buzz && !this.buzz.tried.has(playerId),
      myVote: this.poll?.votes.get(playerId) ?? null,
    };
  }
}
