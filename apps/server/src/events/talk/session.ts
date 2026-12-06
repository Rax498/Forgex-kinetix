// Talk event: the AI host gives each person a prompt, they answer, the AI scores the answer against
// the organiser's material, and the organiser gets a report at the end.
// Buzzer mode (host tool): each question goes to everyone and the first to buzz answers.
import { randomUUID } from 'node:crypto';
import type {
  GameMeta,
  Intent,
  TalkCheck,
  TalkContent,
  TalkGame,
  TalkHostView,
  TalkPack,
  TalkPlayerView,
  TalkReport,
  TalkReportRow,
  TalkView,
  Verdict,
} from '@app/shared';
import { ANSWER_GRACE_MS, GameError, Session, type BasePlayer, type SessionDeps } from '../../engine/session';
import { buildPackTask, checkAnswerTask, reportTask, type CheckResult, type ReportSummary } from './ai';

interface Step {
  playerId: string;
  promptIndex: number;
}
interface StoredCheck extends TalkCheck {
  playerId: string;
}

export class TalkSession extends Session<BasePlayer> {
  pack: TalkPack | null = null;
  steps: Step[] = [];
  stepIndex = -1;
  checks: StoredCheck[] = [];
  lastCheck: TalkCheck | null = null;
  report: TalkReport | null = null;
  /** Buzzer mode: the open buzz window (a new id each time it opens) and who has tried this question. */
  buzz: { id: string; opensAt: number; endsAt: number; msTotal: number; tried: Set<string> } | null = null;

  constructor(
    id: string,
    readonly game: TalkGame,
    readonly content: TalkContent,
    deps: SessionDeps,
  ) {
    super(id, game as GameMeta, deps);
  }

  /** Group discussion: one topic, every person speaks in every round. */
  private get discussion(): boolean {
    return this.game.style === 'discussion';
  }

  /** The AI judge scores answers. Always on with the buzzer (someone has to be right). */
  private get judged(): boolean {
    return this.game.judge || this.buzzer;
  }

  /** Buzzer mode: questions go to everyone; not for discussions. */
  private get buzzer(): boolean {
    return this.game.mode === 'buzzer' && !this.discussion;
  }

  protected createPlayer(base: BasePlayer): BasePlayer {
    return base;
  }

  /** The AI builds the session from the organiser's material (or the default material). */
  async prepare(material?: string): Promise<void> {
    this.phase = 'preparing';
    this.changed();
    const text = material?.trim() || this.content.material;
    this.record({ t: 'prepare', customMaterial: !!material?.trim() });
    this.pack = await this.ai(buildPackTask(text, this.game.prompts, this.deps.lang, this.content.fallback, this.game.style));
    if (this.phase === 'ended') return; // host ended it meanwhile
    this.phase = 'lobby';
    this.changed();
  }

  /** Custom events: fewer situations or rounds, or less time per answer (before the start only). */
  adjust(change: { count?: number; seconds?: number }): void {
    if (this.phase !== 'lobby' || !this.pack) return;
    if (change.count) this.pack = { ...this.pack, prompts: this.pack.prompts.slice(0, Math.max(1, change.count)) };
    if (change.seconds) this.game.turnSeconds = change.seconds;
  }

  start(): void {
    if (this.phase !== 'lobby' || !this.pack) throw new GameError('game_started');
    if (this.players.length === 0) throw new GameError('need_players');
    const count = this.players.length;
    if (this.buzzer) {
      // One step per question; whoever buzzes first answers it.
      this.steps = this.pack.prompts.map((_, i) => ({ playerId: '', promptIndex: i }));
    } else if (this.discussion) {
      // Everyone speaks in every round; a different person opens each round.
      this.steps = this.pack.prompts.flatMap((_, round) =>
        this.players.map((_, k) => ({ playerId: this.players[(k + round) % count].id, promptIndex: round })),
      );
    } else {
      // Every player gets at least one prompt; with more prompts than players, turns go round.
      const total = Math.max(this.pack.prompts.length, count);
      this.steps = Array.from({ length: total }, (_, i) => ({
        playerId: this.players[i % count].id,
        promptIndex: i % this.pack!.prompts.length,
      }));
    }
    const n = this.steps.length;
    this.record({ t: 'start', players: this.players.map((p) => p.name), steps: n });
    this.say(this.pack.briefing);
    this.nextStep();
  }

  skip(): void {
    if (this.phase === 'buzzing' && this.buzz) return this.noBuzz(this.buzz.id);
    if (!this.turn || (this.phase !== 'answering' && this.phase !== 'checking')) return;
    this.recordMissed('skipped', this.line('talk_skipped', { name: this.player(this.turn.playerId).name }));
  }

  async act(playerId: string, turnId: string, answer: string, via: 'voice' | 'text'): Promise<void> {
    if (this.keepLate(playerId, turnId, answer, via)) return;
    if (this.phase !== 'answering' || !this.isCurrentTurn(turnId)) return; // late or repeated
    if (this.turn!.playerId !== playerId) throw new GameError('not_your_turn');

    const p = this.player(playerId);
    const prompt = this.currentPrompt()!;
    this.clearTimer();
    this.phase = 'checking';
    this.say(this.line('action', { name: p.name, text: answer }), 'action');
    this.record({ t: 'answer', turnId, playerId, answer, via });
    this.changed();

    // AI judge off: no AI call; the host thanks the person and moves on (nothing is scored).
    const result: CheckResult = !this.judged
      ? { verdict: 'unchecked', covered: [], feedback: this.line('talk_thanks', { name: p.name }) }
      : await this.ai(
      checkAnswerTask({
        prompt: prompt.text,
        expected: prompt.expected,
        answer,
        name: p.name,
        lang: this.deps.lang,
        uncheckedLine: this.line('talk_unchecked', { points: prompt.expected.join('; ') }),
        discussion: this.discussion ? { topic: this.pack!.title, earlier: this.earlierTurns() } : undefined,
      }),
      );
    if (this.phase !== 'checking' || !this.isCurrentTurn(turnId)) return; // skipped or ended meanwhile
    this.applyCheck(p, answer, result);
  }

  handlePlayer(playerId: string, intent: Intent): void {
    if (intent.type !== 'buzz') throw new GameError('bad_intent');
    // Late buzzes (the window closed or someone was first) are ignored.
    if (this.phase !== 'buzzing' || !this.buzz || this.buzz.id !== intent.buzzId) return;
    if (this.buzz.tried.has(playerId)) throw new GameError('already_buzzed');
    const p = this.player(playerId);
    this.buzz.tried.add(playerId);
    this.phase = 'answering';
    this.startTurn(p.id, this.game.turnSeconds, (turnId) => this.timeout(turnId));
    this.record({ t: 'buzz', playerId });
    this.say(this.line('buzz_first', { name: p.name }));
    this.changed();
  }

  /** Buzzer mode: open the buzzers for the current question (again, after a wrong answer). */
  private openBuzz(again: boolean): void {
    const prompt = this.currentPrompt()!;
    const msTotal = this.game.turnSeconds * 1000;
    const id = randomUUID();
    this.turn = null;
    this.phase = 'buzzing';
    this.say(again ? this.line('buzz_again') : this.line('buzz_question', { number: this.stepIndex + 1, prompt: prompt.text }));
    // The buzz clock starts when the host has finished reading the question.
    const opensAt = this.speechDone();
    this.buzz = { id, opensAt, endsAt: msTotal ? opensAt + msTotal : 0, msTotal, tried: again && this.buzz ? this.buzz.tried : new Set() };
    if (msTotal) this.setTimer(opensAt + msTotal + ANSWER_GRACE_MS - Date.now(), () => this.noBuzz(id));
    else this.clearTimer(); // no time limit: the host moves on with Skip
    this.changed();
  }

  /** Buzzer mode: nobody buzzed in time; the host gives the answer and moves on. */
  private noBuzz(id: string): void {
    if (this.phase !== 'buzzing' || this.buzz?.id !== id) return;
    this.clearTimer();
    this.say(this.line('buzz_none', { points: this.currentPrompt()!.expected.join('; ') }), 'system');
    this.nextStep();
  }

  /** After an answer: next step, or in buzzer mode re-open the buzzers if it was not right and someone is left. */
  private afterAnswer(verdict: Verdict): void {
    const left = this.players.some((p) => p.connected && !this.buzz?.tried.has(p.id));
    if (this.buzzer && verdict !== 'correct' && left) return this.openBuzz(true);
    this.nextStep();
  }

  // ---------- flow ----------
  private currentPrompt() {
    const step = this.steps[this.stepIndex];
    return step && this.pack ? this.pack.prompts[step.promptIndex] : null;
  }

  /** What people have said so far, for judging whether a speaker responds to others. */
  private earlierTurns(): string[] {
    return this.checks
      .filter((c) => c.answer)
      .slice(-10)
      .map((c) => `${c.playerName}: ${c.answer.slice(0, 300)}`);
  }

  private nextStep(): void {
    this.turn = null;
    this.stepIndex++;
    if (this.stepIndex >= this.steps.length) {
      void this.finishWithReport();
      return;
    }
    if (this.buzzer) return this.openBuzz(false);
    const step = this.steps[this.stepIndex];
    const p = this.player(step.playerId);
    this.phase = 'answering';
    this.startTurn(p.id, this.game.turnSeconds, (turnId) => this.timeout(turnId));
    const prompt = this.currentPrompt()!.text;
    if (!this.discussion) this.say(this.line('talk_prompt', { name: p.name, prompt }));
    else if (this.stepIndex % this.players.length === 0) {
      // First speaker of a round hears the round; the others only hear their name.
      this.say(this.line('gd_round', { name: p.name, round: step.promptIndex + 1, prompt }));
    } else this.say(this.line('gd_next', { name: p.name }));
    this.changed();
  }

  private timeout(turnId: string): void {
    if (this.phase !== 'answering' || !this.isCurrentTurn(turnId)) return;
    this.recordMissed('skipped', this.line('talk_timeout', { name: this.player(this.turn!.playerId).name }));
  }

  private pointsFor(verdict: Verdict): number {
    const { points } = this.game;
    return verdict === 'correct' ? points.correct : verdict === 'partly' ? points.partly : verdict === 'wrong' ? points.wrong : 0;
  }

  private store(p: BasePlayer, answer: string, verdict: Verdict, feedback: string, coveredIdx: number[]): void {
    const prompt = this.currentPrompt()!;
    const check: StoredCheck = {
      playerId: p.id,
      playerName: p.name,
      prompt: prompt.text,
      answer,
      verdict,
      feedback,
      covered: prompt.expected.filter((_, i) => coveredIdx.includes(i)),
      missed: prompt.expected.filter((_, i) => !coveredIdx.includes(i)),
      points: this.pointsFor(verdict),
    };
    p.score += check.points;
    this.checks.push(check);
    const { playerId: _, ...shown } = check;
    this.lastCheck = shown;
    this.record({ t: 'check', ...check });
  }

  private applyCheck(p: BasePlayer, answer: string, result: CheckResult): void {
    this.store(p, answer, result.verdict, result.feedback, result.covered);
    this.say(result.feedback);
    this.afterAnswer(result.verdict);
  }

  /** The last turn that ran out of time: words that arrive for it a little later are still kept. */
  private missed: { turnId: string; playerId: string; check: StoredCheck; at: number } | null = null;

  /**
   * An answer for a turn whose time ran out (speech still being sent, a slow phone): keep the words on that
   * person's record (report, CSV, later speakers in a discussion), marked late and not scored. Nothing is said,
   * so the next speaker is not interrupted. Returns true if the answer was kept.
   */
  private keepLate(playerId: string, turnId: string, answer: string, via: 'voice' | 'text'): boolean {
    const m = this.missed;
    if (!m || m.turnId !== turnId || m.playerId !== playerId || m.check.answer || Date.now() - m.at > 60_000) return false;
    m.check.answer = answer.slice(0, 600);
    m.check.late = true;
    this.record({ t: 'lateAnswer', turnId, playerId, answer, via });
    this.changed();
    return true;
  }

  /** No answer (time ran out or the host skipped). */
  private recordMissed(verdict: 'skipped', line: string): void {
    this.clearTimer();
    const p = this.player(this.turn!.playerId);
    const turnId = this.turn!.turnId;
    this.store(p, '', verdict, line, []);
    this.missed = { turnId, playerId: p.id, check: this.checks.at(-1)!, at: Date.now() };
    this.say(line, 'system');
    this.afterAnswer(verdict);
  }

  // ---------- report ----------
  private rows(): TalkReportRow[] {
    const { points, passPercent } = this.game;
    return this.players.map((p) => {
      const answers = this.checks.filter((c) => c.playerId === p.id).map(({ playerId: _, ...c }) => c);
      // Answers the AI couldn't check don't count against the person.
      const max = answers.filter((a) => a.verdict !== 'unchecked').length * points.correct;
      const percent = max ? Math.round((100 * p.score) / max) : 0;
      return { playerId: p.id, name: p.name, score: p.score, max, percent, passed: max > 0 && percent >= passPercent, answers };
    });
  }

  /** A summary built by code: used when the AI is offline, and when the host ends early. */
  private codeSummary(rows: TalkReportRow[]): ReportSummary {
    const assessed = rows.filter((r) => r.max > 0);
    const avg = assessed.length ? Math.round(assessed.reduce((s, r) => s + r.percent, 0) / assessed.length) : 0;
    const missed = new Map<string, number>();
    for (const c of this.checks) for (const m of c.missed) missed.set(m, (missed.get(m) ?? 0) + 1);
    const weakPoints = [...missed.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m]) => m);
    return {
      summary: this.line('talk_report_summary', { passed: rows.filter((r) => r.passed).length, total: rows.length, avg }),
      weakPoints,
    };
  }

  private async finishWithReport(): Promise<void> {
    this.phase = 'reporting';
    this.changed();
    const rows = this.rows();
    if (!this.judged) {
      // No judge: the report lists what people said; no AI summary, scores or pass marks.
      const answered = this.checks.filter((c) => c.answer).length;
      this.report = { scored: false, summary: this.line('talk_answers_summary', { n: answered, total: this.checks.length }), weakPoints: [], passPercent: 0, rows };
      return this.finish('done');
    }
    const fallback = this.codeSummary(rows);
    const facts = this.checks
      .map((c) => `- ${c.playerName}: "${c.prompt}" -> ${c.verdict}${c.missed.length ? `; missed: ${c.missed.join('; ')}` : ''}`)
      .join('\n');
    const summary = await this.ai(reportTask({ title: this.pack!.title, facts, lang: this.deps.lang, fallback }));
    if (this.phase !== 'reporting') return; // ended meanwhile
    this.report = { ...summary, scored: true, passPercent: this.game.passPercent, rows };
    this.finish('done');
  }

  protected onStop(): void {
    if (this.checks.length) {
      const rows = this.rows();
      this.report = this.judged
        ? { ...this.codeSummary(rows), scored: true, passPercent: this.game.passPercent, rows }
        : { scored: false, summary: this.line('talk_answers_summary', { n: this.checks.filter((c) => c.answer).length, total: this.checks.length }), weakPoints: [], passPercent: 0, rows };
    }
  }

  /** The report as CSV (one row per answer), for the organiser to download. */
  reportCsv(): string | null {
    if (!this.report) return null;
    const cell = (v: string | number | boolean) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [['Name', 'Score', 'Max', 'Percent', 'Passed', 'Situation', 'Answer', 'Verdict', 'Missed'].map(cell).join(',')];
    for (const r of this.report.rows) {
      const answers = r.answers.length ? r.answers : [null];
      for (const a of answers) {
        lines.push(
          [r.name, r.score, r.max, r.percent, r.passed ? 'yes' : 'no', a?.prompt ?? '', a?.answer ?? '', a?.verdict ?? '', a?.missed.join('; ') ?? '']
            .map(cell)
            .join(','),
        );
      }
    }
    return lines.join('\r\n');
  }

  // ---------- views ----------
  private talkView(): TalkView {
    const prompt = this.currentPrompt();
    return {
      ...this.baseView(),
      kind: 'talk',
      style: this.game.style,
      mode: this.buzzer ? 'buzzer' : 'turns',
      judged: this.judged,
      buzz:
        this.phase === 'buzzing' && this.buzz
          ? {
              id: this.buzz.id,
              msLeft: Math.max(0, this.buzz.endsAt - Date.now()),
              msTotal: this.buzz.msTotal,
              msToOpen: Math.max(0, this.buzz.opensAt - Date.now()),
              tried: this.players.filter((p) => this.buzz!.tried.has(p.id)).map((p) => p.name),
            }
          : null,
      title: this.pack?.title ?? this.meta.title,
      briefing: this.pack?.briefing ?? null,
      prompt:
        prompt && (this.phase === 'answering' || this.phase === 'checking' || this.phase === 'buzzing')
          ? this.discussion
            ? { index: this.steps[this.stepIndex].promptIndex + 1, total: this.pack!.prompts.length, text: prompt.text }
            : { index: this.stepIndex + 1, total: this.steps.length, text: prompt.text }
          : null,
      lastCheck: this.lastCheck,
    };
  }

  hostView(joinUrl: string): TalkHostView {
    return { ...this.talkView(), role: 'host', joinUrl, report: this.report };
  }

  playerView(playerId: string): TalkPlayerView {
    const p = this.player(playerId);
    return {
      ...this.talkView(),
      role: 'player',
      you: { id: p.id, name: p.name },
      yourTurn: this.phase === 'answering' && this.turn?.playerId === playerId,
      canBuzz: this.phase === 'buzzing' && !!this.buzz && !this.buzz.tried.has(playerId),
      myResult: this.report?.rows.find((r) => r.playerId === playerId) ?? null,
    };
  }
}
