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
  /**
   * check style only. turns: each person in turn. buzzer: the question goes to everyone, the first to buzz
   * answers; a wrong answer re-opens the buzzers for the others.
   */
  mode: z.enum(['turns', 'buzzer']).default('turns'),
  /** false: no AI judge. The host thanks each person and moves on; nothing is scored. */
  judge: z.boolean().default(true),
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
  /** The answer came after the time ran out: kept (and shown), not scored. */
  late?: boolean;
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
  /** false when the AI judge was off: the report lists answers only, no scores or pass marks. */
  scored: boolean;
  summary: string;
  weakPoints: string[];
  passPercent: number;
  rows: TalkReportRow[];
}

// ---------- Views ----------
export interface TalkView extends BaseView {
  kind: 'talk';
  style: TalkGame['style'];
  mode: TalkGame['mode'];
  /** The AI judge scores answers (false: moderated only, nothing scored). */
  judged: boolean;
  /** Buzzer mode while the buzzers are open: the id goes back with a buzz; who has tried this question. */
  buzz: { id: string; msLeft: number; msTotal: number; msToOpen: number; tried: string[] } | null;
  briefing: string | null;
  /** The prompt being answered now. In a discussion, index and total count rounds. */
  prompt: { index: number; total: number; text: string } | null;
  lastCheck: TalkCheck | null;
}
export interface TalkHostView extends TalkView, HostFields {
  report: TalkReport | null;
}
export interface TalkPlayerView extends TalkView, PlayerFields {
  /** Buzzers are open and this person has not tried this question yet. */
  canBuzz: boolean;
  /** Only this player's own row of the report. */
  myResult: TalkReportRow | null;
}
