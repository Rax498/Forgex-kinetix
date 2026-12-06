// Auction event: the AI auctioneer calls each lot, team owners bid against a clock that restarts on
// every bid, and code keeps the purses and squads. Each person who joins is one team.
import { randomUUID } from 'node:crypto';
import type {
  AuctionBuy,
  AuctionContent,
  AuctionGame,
  AuctionHostView,
  AuctionLot,
  AuctionPlayerView,
  AuctionView,
  GameMeta,
  Intent,
  PlayerPublic,
} from '@app/shared';
import { GameError, Session, type BasePlayer, type SessionDeps } from '../../engine/session';
import { lotCallsTask, summaryTask } from './ai';

interface Team extends BasePlayer {
  purse: number;
  squad: AuctionBuy[];
}

/** How long a "Sold!" stays on screen before the next lot. */
const SOLD_PAUSE_MS = 3500;

/**
 * The organiser's own list: one lot per line, "name, role, base price". Role and price are optional.
 * Returns null if there are fewer than two usable lines.
 */
export function parseLots(text: string, defaultBase: number): AuctionLot[] | null {
  const lots: AuctionLot[] = [];
  for (const raw of text.split('\n')) {
    const parts = raw
      .replace(/^\s*\d+[.)]\s*/, '')
      .split(/\s*[,|\t]\s*|\s+-\s+/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (!parts.length) continue;
    const last = parts.at(-1)!;
    const price = /^\d+$/.test(last.replace(/[^\d]/g, '')) && /\d/.test(last) && parts.length > 1 ? Number(last.replace(/[^\d]/g, '')) : null;
    if (price !== null) parts.pop();
    const [name, role] = parts;
    if (!name || name.length > 60) continue;
    lots.push({ name, role: (role ?? '').slice(0, 40) || '-', base: price && price > 0 ? price : defaultBase });
  }
  return lots.length >= 2 ? lots : null;
}

export class AuctionSession extends Session<Team> {
  lots: AuctionLot[] = [];
  calls: string[] = [];
  lotIndex = -1;
  lotId = '';
  bid: { amount: number; teamId: string } | null = null;
  lastSale: AuctionView['lastSale'] = null;
  summary: string | null = null;
  private clock: { endsAt: number; msTotal: number } | null = null;

  constructor(
    id: string,
    readonly game: AuctionGame,
    readonly content: AuctionContent,
    deps: SessionDeps,
  ) {
    super(id, game as GameMeta, deps);
  }

  protected createPlayer(base: BasePlayer): Team {
    return { ...base, purse: this.game.purse, squad: [] };
  }

  protected publicPlayer(p: Team): PlayerPublic {
    return { ...super.publicPlayer(p), score: p.squad.length };
  }

  /** Uses the organiser's list if they pasted one, then asks the AI for the auctioneer's calls. */
  async prepare(material?: string): Promise<void> {
    this.phase = 'preparing';
    this.changed();
    const custom = material?.trim() ? parseLots(material, this.content.lots[0].base) : null;
    this.lots = (custom ?? this.content.lots).slice(0, this.game.lots);
    this.record({ t: 'prepare', customLots: !!custom, lots: this.lots.length });
    const plain = this.lots.map((l) => this.line('auction_call', { name: l.name, role: l.role }));
    this.calls = await this.ai(lotCallsTask(this.lots, this.deps.lang, plain));
    if (this.phase === 'ended') return; // host ended it meanwhile
    this.phase = 'lobby';
    this.changed();
  }

  /** Custom events: fewer lots, or a shorter bid clock (before the start only). */
  adjust(change: { count?: number; seconds?: number }): void {
    if (this.phase !== 'lobby') return;
    if (change.count) {
      const n = Math.max(1, change.count);
      this.lots = this.lots.slice(0, n);
      this.calls = this.calls.slice(0, n);
    }
    if (change.seconds) this.game.bidSeconds = change.seconds;
  }

  start(): void {
    if (this.phase !== 'lobby') throw new GameError('game_started');
    if (this.players.length < 2) throw new GameError('need_two_teams');
    this.record({ t: 'start', teams: this.players.map((p) => p.name), lots: this.lots.length });
    this.say(this.content.briefing);
    this.nextLot(true);
  }

  /** Host pressed Skip: the hammer falls now. */
  skip(): void {
    if (this.phase === 'bidding') this.close();
  }

  /** A spoken or typed bid: a number in the words is the amount, otherwise it is the next valid bid. */
  async act(playerId: string, lotId: string, text: string): Promise<void> {
    const said = text.match(/\d+/);
    this.placeBid(playerId, lotId, said ? Number(said[0]) : undefined);
  }

  handlePlayer(playerId: string, intent: Intent): void {
    if (intent.type !== 'bid') throw new GameError('bad_intent');
    this.placeBid(playerId, intent.lotId, intent.amount);
  }

  // ---------- rules ----------
  private get lot(): AuctionLot | null {
    return this.lots[this.lotIndex] ?? null;
  }

  private nextBid(): number {
    return this.bid ? this.bid.amount + this.game.increment : (this.lot?.base ?? 0);
  }

  /** Why a team cannot bid now, or null. */
  private blocked(team: Team): AuctionPlayerView['blocked'] {
    if (this.bid?.teamId === team.id) return 'highest';
    if (team.squad.length >= this.game.squadSize) return 'squad_full';
    if (team.purse < this.nextBid()) return 'purse';
    return null;
  }

  private placeBid(playerId: string, lotId: string, amount?: number): void {
    if (this.phase !== 'bidding' || lotId !== this.lotId) return; // late: the lot has closed
    const team = this.player(playerId);
    const why = this.blocked(team);
    if (why === 'highest') throw new GameError('already_highest');
    if (why === 'squad_full') throw new GameError('squad_full');
    const value = amount ?? this.nextBid();
    if (value < this.nextBid()) throw new GameError('bid_too_low');
    if (value > team.purse) throw new GameError('not_enough_purse');
    this.bid = { amount: value, teamId: team.id };
    this.say(this.line('auction_bid', { team: team.name, amount: value, unit: this.content.unit }), 'action');
    this.record({ t: 'bid', lot: this.lot!.name, playerId, amount: value });
    this.startClock(this.game.bidSeconds);
    this.changed();
  }

  // ---------- flow ----------
  private startClock(seconds: number): void {
    const msTotal = seconds * 1000;
    this.clock = { endsAt: Date.now() + msTotal, msTotal };
    const lotId = this.lotId;
    this.setTimer(msTotal, () => this.phase === 'bidding' && lotId === this.lotId && this.close());
  }

  private nextLot(first = false): void {
    this.lotIndex++;
    const everyoneFull = this.players.every((p) => p.squad.length >= this.game.squadSize);
    if (!this.lot || everyoneFull) {
      void this.finishWithSummary();
      return;
    }
    this.phase = 'bidding';
    this.lotId = randomUUID();
    this.bid = null;
    const lot = this.lot;
    this.say(
      this.line('auction_lot', { number: this.lotIndex + 1, call: this.calls[this.lotIndex], base: lot.base, unit: this.content.unit }),
    );
    // The first lot waits a little longer: the opening line is still being read out.
    this.startClock(this.game.bidSeconds + this.game.callSeconds + (first ? this.game.callSeconds : 0));
    this.changed();
  }

  /** The clock ran out (or the host skipped): sold to the highest bidder, or unsold. */
  private close(): void {
    const lot = this.lot!;
    this.clearTimer();
    this.clock = null;
    if (this.bid) {
      const team = this.player(this.bid.teamId);
      team.purse -= this.bid.amount;
      team.squad.push({ name: lot.name, role: lot.role, price: this.bid.amount });
      this.lastSale = { name: lot.name, teamName: team.name, price: this.bid.amount };
      this.say(this.line('auction_sold', { name: lot.name, team: team.name, amount: this.bid.amount, unit: this.content.unit }));
    } else {
      this.lastSale = { name: lot.name, teamName: null, price: 0 };
      this.say(this.line('auction_unsold', { name: lot.name }));
    }
    this.record({ t: 'lot', ...this.lastSale });
    this.phase = 'sold';
    this.changed();
    this.setTimer(SOLD_PAUSE_MS, () => this.phase === 'sold' && this.nextLot());
  }

  private codeSummary(): string {
    const spent = (t: Team) => this.game.purse - t.purse;
    const top = [...this.players].sort((a, b) => spent(b) - spent(a))[0];
    const sold = this.players.reduce((n, t) => n + t.squad.length, 0);
    return this.line('auction_summary', { sold, team: top?.name ?? '-', amount: top ? spent(top) : 0, unit: this.content.unit });
  }

  private async finishWithSummary(): Promise<void> {
    this.phase = 'closing';
    this.clock = null;
    this.changed();
    const facts = this.players
      .map((t) => `- ${t.name}: ${t.squad.map((b) => `${b.name} (${b.role}) for ${b.price}`).join(', ') || 'no players'}; purse left ${t.purse}`)
      .join('\n');
    const text = await this.ai(summaryTask(`Unit: ${this.content.unit}\n${facts}`, this.deps.lang, this.codeSummary()));
    if (this.phase !== 'closing') return; // ended meanwhile
    this.summary = text;
    this.say(text);
    this.finish('done');
  }

  protected onStop(): void {
    this.clock = null;
    this.summary ??= this.codeSummary();
  }

  // ---------- views ----------
  private auctionView(): AuctionView {
    const lot = this.lot;
    const live = this.phase === 'bidding' || this.phase === 'sold';
    const bidder = this.bid ? this.players.find((p) => p.id === this.bid!.teamId) : null;
    return {
      ...this.baseView(),
      kind: 'auction',
      unit: this.content.unit,
      briefing: this.content.briefing,
      lot:
        lot && live
          ? { id: this.lotId, index: this.lotIndex + 1, total: this.lots.length, name: lot.name, role: lot.role, base: lot.base, call: this.calls[this.lotIndex] }
          : null,
      bid: this.bid && bidder && live ? { amount: this.bid.amount, teamId: bidder.id, teamName: bidder.name } : null,
      nextBid: this.nextBid(),
      clock: this.clock && this.phase === 'bidding' ? { msLeft: Math.max(0, this.clock.endsAt - Date.now()), msTotal: this.clock.msTotal } : null,
      teams: this.players.map((t) => ({
        id: t.id,
        name: t.name,
        connected: t.connected,
        purse: t.purse,
        slotsLeft: this.game.squadSize - t.squad.length,
        squad: t.squad,
      })),
      lastSale: this.lastSale,
      summary: this.summary,
    };
  }

  hostView(joinUrl: string): AuctionHostView {
    return { ...this.auctionView(), role: 'host', joinUrl };
  }

  playerView(playerId: string): AuctionPlayerView {
    const team = this.player(playerId);
    return {
      ...this.auctionView(),
      role: 'player',
      you: { id: team.id, name: team.name },
      yourTurn: false,
      blocked: this.blocked(team),
    };
  }
}
