// Auction event: the AI auctioneer calls each lot, team owners bid against a timer, code keeps the
// purses and squads. Works for a mock IPL auction or any list of names with base prices.
import { z } from 'zod';
import { GameMetaSchema, type BaseView, type HostFields, type PlayerFields } from './common';

const Text = z.string().trim().min(1);

/** games/<id>/game.yaml for type: auction. Numbers only; text lives in games/<id>/<lang>.yaml. */
export const AuctionGameSchema = GameMetaSchema.extend({
  type: z.literal('auction'),
  /** What every team starts with, in whole units (e.g. crore). */
  purse: z.number().int().min(1),
  /** How much a bid raises the price. */
  increment: z.number().int().min(1),
  /** Players a team may buy. */
  squadSize: z.number().int().min(1),
  /** The clock restarts at this on every bid. */
  bidSeconds: z.number().int().min(3),
  /** Extra seconds on a new lot, while the auctioneer calls it. */
  callSeconds: z.number().int().min(0).default(6),
  /** How many lots to auction from the list. */
  lots: z.number().int().min(1).max(40),
});
export type AuctionGame = z.infer<typeof AuctionGameSchema>;

export const AuctionLotSchema = z.object({
  name: Text,
  role: Text,
  /** Base price in whole units. */
  base: z.number().int().min(1),
});
export type AuctionLot = z.infer<typeof AuctionLotSchema>;

/** games/<id>/<lang>.yaml: the unit word, the opening line and the default list of lots. */
export const AuctionContentSchema = z.object({
  unit: Text,
  briefing: Text,
  lots: z.array(AuctionLotSchema).min(2),
});
export type AuctionContent = z.infer<typeof AuctionContentSchema>;

export interface AuctionBuy {
  name: string;
  role: string;
  price: number;
}
export interface AuctionTeam {
  id: string;
  name: string;
  connected: boolean;
  purse: number;
  slotsLeft: number;
  squad: AuctionBuy[];
}

// ---------- Views ----------
export interface AuctionView extends BaseView {
  kind: 'auction';
  unit: string;
  briefing: string | null;
  /** The lot on the block now. `id` goes back with every bid so a late bid is ignored. */
  lot: { id: string; index: number; total: number; name: string; role: string; base: number; call: string } | null;
  /** The highest bid so far on this lot. */
  bid: { amount: number; teamId: string; teamName: string } | null;
  /** What the next bid must be at least. */
  nextBid: number;
  clock: { msLeft: number; msTotal: number } | null;
  teams: AuctionTeam[];
  /** The last lot that closed: sold to a team, or unsold (teamName null). */
  lastSale: { name: string; teamName: string | null; price: number } | null;
  /** The auctioneer's closing summary, once the auction has ended. */
  summary: string | null;
}
export interface AuctionHostView extends AuctionView, HostFields {}
export interface AuctionPlayerView extends AuctionView, PlayerFields {
  /** Why this team cannot bid right now, or null if it can. */
  blocked: 'highest' | 'squad_full' | 'purse' | null;
}
