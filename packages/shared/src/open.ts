// Open floor: just the host. Anyone in the room speaks or types at any time; the host replies in its
// persona, using the event details. No turns, no scores, no fixed theme.
import { z } from 'zod';
import { GameMetaSchema, type BaseView, type HostFields, type PlayerFields } from './common';
import { HOST_TOOL_IDS, type HostToolId } from './show';

/** games/<id>/game.yaml for type: open. */
export const OpenGameSchema = GameMetaSchema.extend({
  type: z.literal('open'),
  /** The open floor ends after this many host replies (or when the host presses Skip / End this part). */
  replies: z.number().int().min(1).max(60),
  /** Host tools the host may use (turns, timer, buzzer, judge, scoreboard, toss, dice, poll, worldbuilder, report). */
  tools: z.array(z.enum(HOST_TOOL_IDS)).default([]),
  /** A starting point's way of running the part, e.g. "Run this as a quiz" (empty: just host). */
  style: z.string().default(''),
});
export type OpenGame = z.infer<typeof OpenGameSchema>;

/** games/<id>/<lang>.yaml: optional notes for the host (a theme, a mood); empty = no theme. */
export const OpenContentSchema = z.object({ material: z.string().default('') });
export type OpenContent = z.infer<typeof OpenContentSchema>;

export interface OpenMessage {
  id: number;
  /** Who said it; null for the host. */
  name: string | null;
  text: string;
}

export interface OpenView extends BaseView {
  kind: 'open';
  /** The last messages, oldest first. */
  messages: OpenMessage[];
  /** The host is writing a reply. */
  replying: boolean;
  replies: { done: number; total: number };
  tools: HostToolId[];
  /** Scoreboard (when that tool is on), highest first. */
  scores: { id: string; name: string; score: number }[] | null;
  /** Buzzers are open for this question. */
  buzz: { id: string; question: string; tried: string[] } | null;
  /** A poll is open. counts: votes per option. */
  poll: { id: string; question: string; options: string[]; counts: number[]; msLeft: number; msTotal: number } | null;
  /** A countdown without a turn (a challenge for the whole room). */
  clock: { msLeft: number; msTotal: number; msToOpen: number } | null;
  /** The last coin toss or dice roll. */
  random: { kind: 'toss' | 'dice'; result: string; n: number } | null;
  /** The host's end-of-part report (report tool). */
  report: string | null;
}
export interface OpenHostView extends OpenView, HostFields {}
export interface OpenPlayerView extends OpenView, PlayerFields {
  /** The floor is open: this person can send a message. */
  canSend: boolean;
  canBuzz: boolean;
  myVote: number | null;
}
