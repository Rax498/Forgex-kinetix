// A custom event (a show): one host persona and a timed running order of activities (blocks).
// Each block is a normal session of its activity, created when the show is created and prepared in
// parallel. People join the show once and are copied into every block with the same id.
// The show copies each block's spoken lines into its own log, mirrors its turn, and moves on when the
// block ends. The event clock proposes changes when the show runs late; only the organiser applies them.
import { randomUUID } from 'node:crypto';
import { blockTools, usesEngine, type BaseView, type BlockStatus, type GameMeta, type HostToolId, type HostView, type Intent, type PlayerView, type Result, type ShowBlock, type ShowChange, type ShowInfo, type ShowSpec } from '@app/shared';
import { GameError, Session, type BasePlayer, type SessionDeps } from '../../engine/session';
import type { EventCatalog } from '../index';
import { QuestSession } from '../quest/session';
import { activityDef } from '../activities';

const MIN = 60_000;
/** A block that ends this far off plan makes the clock propose changes. */
const DRIFT_MS = 2 * MIN;
const EXTEND_MS = 2 * MIN;

interface Block {
  spec: ShowBlock;
  /** The part's host tools, and whether the starting point's built-in engine runs it (else the flexible host). */
  tools: HostToolId[];
  engine: boolean;
  title: string;
  session: Session;
  status: BlockStatus;
  plannedMs: number;
  startedAt: number | null;
  usedMs: number | null;
  /** Current situations / rounds / lots / scenes, and seconds per turn. */
  count: number;
  seconds: number;
  /** Log id of the block's last line already copied into the show's log. */
  readId: number;
}

export class ShowSession extends Session<BasePlayer> {
  blocks: Block[];
  /** The block running now or just finished; -1 before the start. */
  index = -1;
  changes: ShowChange[] = [];
  startedAt: number | null = null;
  private stopping = false;

  constructor(
    id: string,
    readonly spec: ShowSpec,
    catalog: EventCatalog,
    deps: SessionDeps,
  ) {
    const maxPlayers = Math.min(...spec.blocks.map((b) => catalog.activities.find((t) => t.id === b.activity)?.maxPlayers ?? 12));
    const meta: GameMeta = {
      id: 'custom',
      type: 'show',
      module: 'event',
      title: spec.title,
      description: spec.title,
      icon: 'blocks',
      theme: 'kinetix',
      maxPlayers,
      persona: spec.persona,
    };
    super(id, meta, { ...deps, persona: spec.persona, reference: spec.reference });
    const blockDeps: SessionDeps = { ...this.deps, onChange: () => this.sync() };
    this.blocks = spec.blocks.map((b) => {
      const activity = catalog.activities.find((t) => t.id === b.activity)!;
      const tools = blockTools(b);
      const engine = usesEngine(b.activity, tools);
      // Tools that match a starting point: its tested engine. Any other set: the flexible host, with exactly those tools.
      const session = engine
        ? catalog.createBlock(b.activity, b.template, id, blockDeps, {
            count: b.count,
            seconds: b.seconds,
            buzzer: tools.includes('buzzer'),
            timer: tools.includes('timer'),
            judge: tools.includes('judge'),
          })
        : catalog.createBlock('open', undefined, id, blockDeps, {
            count: b.activity === 'open' ? b.count : Math.min(60, Math.max(12, (b.count ?? 4) * 5)),
            tools: tools.filter((t) => t !== 'bidclock'),
            style: b.activity === 'open' ? '' : this.line(`style_${b.activity}`, { count: b.count ?? 4 }),
          });
      return {
        spec: b,
        tools,
        engine,
        title: b.title?.trim() || this.line(`activity_${b.activity}`),
        session,
        status: 'next' as BlockStatus,
        plannedMs: b.minutes * MIN,
        startedAt: null,
        usedMs: null,
        count: b.count ?? activity.count.default,
        seconds: b.seconds ?? activity.seconds.default,
        readId: -1,
      };
    });
  }

  protected createPlayer(base: BasePlayer): BasePlayer {
    return base;
  }

  private get current(): Block | undefined {
    return this.blocks[this.index];
  }

  /** The block whose screen is shown: the current one, or the first one before the start. */
  private get shown(): Block {
    return this.current ?? this.blocks.find((b) => b.status !== 'dropped') ?? this.blocks[0];
  }

  /** The block session whose report the host may download (the current one). */
  reportSession(): Session | null {
    return this.current?.session ?? null;
  }

  // ---------- setup ----------
  async prepare(): Promise<void> {
    this.phase = 'preparing';
    this.changed();
    this.record({ t: 'prepare', show: this.spec.title, blocks: this.spec.blocks.map((b) => b.activity) });
    // Every block builds its content now (in parallel), so there is no wait between blocks.
    // A quiz with no prompt of its own is written from the event details.
    // An empty prompt never brings in an example's content: a quiz uses the event details, a discussion gets a
    // fresh topic for this event, the open floor has no theme. (Story without the world builder: the ready story.)
    const prompt = (b: Block): string | undefined => {
      const own = b.spec.material.trim();
      const ref = this.spec.reference.trim();
      if (!b.engine && b.spec.activity !== 'discussion') return own || (b.spec.activity === 'check' ? ref : '') || undefined;
      switch (b.spec.activity) {
        case 'quest':
          return b.tools.includes('worldbuilder') ? own || undefined : undefined;
        case 'check':
          return own || ref || undefined;
        case 'discussion':
          return own || this.line('gd_pick_topic', { title: this.spec.title, details: ref.slice(0, 1500) }).trim();
        default:
          return own || undefined;
      }
    };
    await Promise.all(this.blocks.map((b) => b.session.prepare(prompt(b))));
    if (this.phase === 'ended') return; // host ended it meanwhile
    this.phase = 'lobby';
    this.changed();
  }

  join(name: string): BasePlayer {
    const p = super.join(name);
    for (const b of this.blocks) b.session.adopt(p);
    this.changed();
    return p;
  }

  setConnected(playerId: string, connected: boolean): void {
    super.setConnected(playerId, connected);
    for (const b of this.blocks) if (b.session.players.some((x) => x.id === playerId)) b.session.setConnected(playerId, connected);
  }

  /** Lobby: start the first block. Between blocks: start the next one. */
  start(): void {
    if (this.phase === 'lobby') {
      if (this.players.length === 0) throw new GameError('need_players');
      this.checkPlayers(this.nextIndex());
      this.startedAt = Date.now();
      const parts = this.blocks.filter((b) => b.status === 'next').map((b) => b.title);
      this.say(this.line('show_welcome', { title: this.spec.title, host: this.spec.persona.name, count: parts.length, parts: parts.join(', ') }));
      this.record({ t: 'start', players: this.players.map((p) => p.name) });
      return this.startBlock(this.nextIndex());
    }
    if (this.phase === 'between') return this.startBlock(this.nextIndex());
    throw new GameError('game_started');
  }

  private nextIndex(): number {
    return this.blocks.findIndex((b, i) => i > this.index && b.status === 'next');
  }

  private checkPlayers(i: number): void {
    const b = this.blocks[i];
    if (b && this.players.length < activityDef(b.spec.activity).minPlayers) throw new GameError('need_two_teams');
  }

  private startBlock(i: number): void {
    if (i < 0) return this.finish('done');
    this.checkPlayers(i);
    const b = this.blocks[i];
    this.index = i;
    this.changes = [];
    b.status = 'live';
    b.startedAt = Date.now();
    b.readId = b.session.log.at(-1)?.id ?? -1;
    this.phase = 'running';
    if (b.session instanceof QuestSession) b.session.autoHeroes();
    this.say(this.line('show_block_start', { number: this.blocks.filter((x) => x.status === 'done').length + 1, title: b.title }), 'system');
    this.record({ t: 'block', index: i, activity: b.spec.activity, title: b.title });
    b.session.speechUntil = Math.max(b.session.speechUntil, this.speechUntil); // the welcome and "Part N" are still being said
    b.session.start();
    this.sync();
  }

  /** Called on every change of the running block. */
  private sync(): void {
    if (this.stopping) return;
    const b = this.current;
    if (!b || this.phase !== 'running') return this.changed();
    const s = b.session;
    // A block's generic "end of the session" line would confuse people mid-event; won or lost is kept.
    const endLine = s.result === 'done' || s.result === 'stopped' ? this.line(s.result) : null;
    for (const l of s.log) {
      if (l.id <= b.readId) continue;
      b.readId = l.id;
      if (s.phase === 'ended' && l.text === endLine) continue;
      this.say(l.text, l.kind, false); // the block already wrote it to the log file
    }
    this.turn = s.turn;
    this.aiStatus = s.aiStatus;
    if (s.phase === 'ended') this.blockEnded(b);
    this.changed();
  }

  private blockEnded(b: Block): void {
    b.status = 'done';
    b.usedMs = Date.now() - (b.startedAt ?? Date.now());
    this.turn = null;
    this.record({ t: 'blockEnd', index: this.index, usedMs: b.usedMs, result: b.session.result });
    const next = this.blocks[this.nextIndex()];
    if (!next) return this.finish('done');
    this.phase = 'between';
    this.changes = this.proposeChanges();
    this.say(this.line('show_block_done', { title: b.title, next: next.title }), 'system');
  }

  // ---------- event clock ----------
  /** Milliseconds behind plan (negative = ahead): done blocks against their plan, plus overrun of the live block. */
  private behindMs(): number {
    if (!this.startedAt) return 0;
    const now = Date.now();
    const donePlanned = this.blocks.filter((b) => b.status === 'done').reduce((s, b) => s + b.plannedMs, 0);
    const live = this.phase === 'running' ? this.current : undefined;
    const liveCredit = live?.startedAt ? Math.min(now - live.startedAt, live.plannedMs) : 0;
    return now - this.startedAt - donePlanned - liveCredit;
  }

  /** Ways to win back the time, for the next blocks: drop an optional block, fewer items, shorter turns. */
  private proposeChanges(): ShowChange[] {
    let need = this.behindMs();
    if (need <= DRIFT_MS) return [];
    const out: ShowChange[] = [];
    this.blocks.forEach((b, i) => {
      if (b.status !== 'next' || need <= 0 || out.length >= 3) return;
      const base = { id: randomUUID(), block: i, blockTitle: b.title };
      const min = activityDef(b.spec.activity).count.min;
      if (b.spec.optional) {
        out.push({ ...base, kind: 'drop', from: b.count, to: 0, saves: Math.round(b.plannedMs / MIN) });
        need -= b.plannedMs;
      } else if (b.count > min) {
        const perItem = b.plannedMs / b.count;
        const cut = Math.min(b.count - min, Math.ceil(need / perItem));
        out.push({ ...base, kind: 'trim', from: b.count, to: b.count - cut, saves: Math.max(1, Math.round((cut * perItem) / MIN)) });
        need -= cut * perItem;
      } else if (b.spec.timer || !activityDef(b.spec.activity).timer) {
        const r = activityDef(b.spec.activity).seconds;
        const to = Math.max(r.min, Math.round(b.seconds * 0.7));
        if (to >= b.seconds) return;
        out.push({ ...base, kind: 'shorter', from: b.seconds, to, saves: Math.max(1, Math.round((b.plannedMs * (1 - to / b.seconds)) / MIN)) });
        need -= b.plannedMs * (1 - to / b.seconds);
      }
    });
    return out;
  }

  private applyChange(id: string): void {
    const c = this.changes.find((x) => x.id === id);
    if (!c) return;
    const b = this.blocks[c.block];
    this.changes = this.changes.filter((x) => x.block !== c.block); // the others for that block are stale now
    if (b.status !== 'next') return this.changed();
    if (c.kind === 'drop') b.status = 'dropped';
    if (c.kind === 'trim') {
      b.session.adjust({ count: c.to });
      b.count = c.to;
    }
    if (c.kind === 'shorter') {
      b.session.adjust({ seconds: c.to });
      b.seconds = c.to;
    }
    this.record({ t: 'change', ...c });
    this.say(this.line(`show_change_${c.kind}`, { title: b.title, from: c.from, to: c.to }), 'system');
    if (this.phase === 'between' && this.nextIndex() < 0) return this.finish('done');
    this.changed();
  }

  handleHost(intent: Intent): void {
    switch (intent.type) {
      case 'applyChange':
        return this.applyChange(intent.id);
      case 'dismissChanges':
        this.changes = [];
        return this.changed();
      case 'extendBlock': {
        const b = this.current;
        if (this.phase !== 'running' || !b) return;
        b.plannedMs += EXTEND_MS;
        this.record({ t: 'extend', index: this.index });
        return this.changed();
      }
      case 'hostTool':
        // A host tool button on the laptop (coin toss, dice): for the running part.
        if (this.phase === 'running') this.current?.session.handleHost(intent);
        return;
      case 'skipBlock':
        // Ends the running block now; its own end (report, sale list...) is shown as usual.
        if (this.phase === 'running') this.current?.session.stop();
        return;
      case 'dropBlock': {
        const b = this.blocks[intent.index];
        if (!b || b.status !== 'next') return;
        b.status = 'dropped';
        this.changes = this.changes.filter((x) => x.block !== intent.index);
        this.record({ t: 'drop', index: intent.index });
        if (this.phase === 'between' && this.nextIndex() < 0) return this.finish('done');
        return this.changed();
      }
      case 'moveBlock': {
        const i = intent.index;
        const j = i + intent.dir;
        const [a, b] = [this.blocks[i], this.blocks[j]];
        if (!a || !b || a.status !== 'next' || b.status !== 'next') return;
        [this.blocks[i], this.blocks[j]] = [b, a];
        this.changes = this.changes.map((c) => ({ ...c, block: c.block === i ? j : c.block === j ? i : c.block }));
        return this.changed();
      }
    }
    throw new GameError('bad_intent');
  }

  get openFloor(): boolean {
    return this.phase === 'running' && !!this.current?.session.openFloor;
  }

  // ---------- the running block ----------
  async act(playerId: string, turnId: string, text: string, via: 'voice' | 'text'): Promise<void> {
    if (this.phase === 'running') await this.current!.session.act(playerId, turnId, text, via);
  }

  skip(): void {
    if (this.phase === 'running') this.current!.session.skip();
  }

  handlePlayer(playerId: string, intent: Intent): void {
    if (this.phase === 'running') this.current!.session.handlePlayer(playerId, intent);
  }

  protected onStop(): void {
    this.stopping = true;
    const b = this.current;
    if (b && this.phase === 'running') {
      b.session.stop();
      b.status = 'done';
      b.usedMs = Date.now() - (b.startedAt ?? Date.now());
    }
  }

  protected endLine(result: Result): string {
    if (result !== 'done') return this.line(result);
    const top = this.info().leaderboard[0];
    return this.line('show_done', { title: this.spec.title, name: top?.name ?? '-', score: top?.score ?? 0 });
  }

  // ---------- views ----------
  private info(): ShowInfo {
    const totals = new Map(this.players.map((p) => [p.id, 0]));
    for (const b of this.blocks) {
      if (b.status !== 'done' && b.status !== 'live') continue;
      for (const p of b.session.players) totals.set(p.id, (totals.get(p.id) ?? 0) + p.score);
    }
    return {
      title: this.spec.title,
      host: this.spec.persona.name,
      index: this.index,
      blocks: this.blocks.map((b) => ({
        activity: b.spec.activity,
        title: b.title,
        minutes: Math.round(b.plannedMs / MIN),
        optional: b.spec.optional,
        status: b.status,
        usedMinutes: b.usedMs === null ? null : Math.max(1, Math.round(b.usedMs / MIN)),
        count: b.count,
        seconds: b.seconds,
        buzzer: b.spec.buzzer,
        timer: b.spec.timer,
        judge: b.spec.judge,
        tools: b.tools,
        engine: b.engine,
      })),
      between: this.phase === 'between',
      clock: this.startedAt ? { elapsed: Math.floor((Date.now() - this.startedAt) / MIN), behind: Math.round(this.behindMs() / MIN) } : null,
      changes: this.changes,
      leaderboard: this.players
        .map((p) => ({ id: p.id, name: p.name, score: totals.get(p.id) ?? 0 }))
        .sort((a, b) => b.score - a.score),
    };
  }

  /** The shown block's own view, with the show's phase, log and running order on top. */
  private wrap<V extends BaseView>(v: V): V {
    const before = this.phase === 'preparing' || this.phase === 'lobby';
    const ended = this.phase === 'ended';
    return {
      ...v,
      phase: before ? this.phase : ended ? 'ended' : v.phase,
      title: before || ended ? this.spec.title : v.title,
      log: this.log.slice(-20),
      result: ended ? this.result : v.result,
      aiStatus: this.aiStatus,
      show: this.info(),
    };
  }

  hostView(joinUrl: string): HostView {
    return this.wrap(this.shown.session.hostView(joinUrl));
  }

  playerView(playerId: string): PlayerView {
    this.player(playerId);
    return this.wrap(this.shown.session.playerView(playerId));
  }
}
