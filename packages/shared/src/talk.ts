// Talk event: the AI host gives each person a prompt, they answer, the AI scores the answer
// against the organiser's material. Works for training, group discussions, classes, interviews.
import { z } from 'zod';
import { GameMetaSchema, type BaseView, type HostFields, type PlayerFields } from './common';

const Text = z.string().trim().min(1);

/** games/<id>/game.yaml for type: talk. Numbers only; text lives in games/<id>/<lang>.yaml. */
export const TalkGameSchema = GameMetaSchema.extend({
  type: z.literal('talk'),
  /**
   * check: each person gets their own situation, scored against the material (training).
   * discussion: one topic, everyone speaks in every round, scored against the round's criteria (group discussion).
   */
  style: z.enum(['check', 'discussion']).default('check'),
  /** How many prompts the AI writes for a session. In a discussion: how many rounds. */
  prompts: z.number().int().min(1).max(12),
  turnSeconds: z.number().int().min(10),
  /** Score needed to pass, as a percentage of the maximum. */
  passPercent: z.number().int().min(0).max(100),
  points: z.object({ correct: z.number().int(), partly: z.number().int(), wrong: z.number().int() }),
});
export type TalkGame = z.infer<typeof TalkGameSchema>;

export const TalkPromptSchema = z.object({
  text: Text,
  /** 1-4 short points a good answer covers, taken from the material. */
  expected: z.array(Text).min(1).max(4),
});
export type TalkPrompt = z.infer<typeof TalkPromptSchema>;

/** A ready-to-run session: what the AI builds from the material. */
export const TalkPackSchema = z.object({
  title: Text,
  briefing: Text,
  prompts: z.array(TalkPromptSchema).min(1).max(12),
});
export type TalkPack = z.infer<typeof TalkPackSchema>;

/** games/<id>/<lang>.yaml: the default material, and a ready pack used if the AI is offline. */
export const TalkContentSchema = z.object({
  material: Text,
  fallback: TalkPackSchema,
});
export type TalkContent = z.infer<typeof TalkContentSchema>;

/** The AI's verdict on one answer. 'skipped' and 'unchecked' are set by code, never by the AI. */
export type Verdict = 'correct' | 'partly' | 'wrong' | 'skipped' | 'unchecked';

export interface TalkCheck {
  playerName: string;
  prompt: string;
  answer: string;
  verdict: Verdict;
  feedback: string;
  covered: string[];
  missed: string[];
  points: number;
}

export interface TalkReportRow {
  playerId: string;
  name: string;
  score: number;
  max: number;
  percent: number;
  passed: boolean;
  answers: TalkCheck[];
}
export interface TalkReport {
  summary: string;
  weakPoints: string[];
  passPercent: number;
  rows: TalkReportRow[];
}

// ---------- Views ----------
export interface TalkView extends BaseView {
  kind: 'talk';
  style: TalkGame['style'];
  briefing: string | null;
  /** The prompt being answered now. In a discussion, index and total count rounds. */
  prompt: { index: number; total: number; text: string } | null;
  lastCheck: TalkCheck | null;
}
export interface TalkHostView extends TalkView, HostFields {
  report: TalkReport | null;
}
export interface TalkPlayerView extends TalkView, PlayerFields {
  /** Only this player's own row of the report. */
  myResult: TalkReportRow | null;
}
