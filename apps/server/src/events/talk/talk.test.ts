// Bots run full talk sessions against the mock AI.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { TalkContentSchema, TalkGameSchema } from '@app/shared';
import type { Llm } from '../../ai';
import { createMockLlm } from '../../ai/mock';
import { loadFile, loadLanguage } from '../../content/load';
import { GameError } from '../../engine/session';
import { TalkSession } from './session';

const game = loadFile(TalkGameSchema, 'games/fire-safety/game.yaml');
const content = loadFile(TalkContentSchema, 'games/fire-safety/en.yaml');
const lang = loadLanguage('en');

const made: TalkSession[] = [];
after(() => made.forEach((s) => s.stop()));

async function makeSession(opts: { llm?: Llm; material?: string } = {}) {
  const s = new TalkSession('TALK', game, content, {
    appName: 'Test',
    lang,
    llm: opts.llm ?? createMockLlm(0),
    aiTimeoutMs: 1000,
    onChange: () => {},
    record: () => {},
  });
  made.push(s);
  await s.prepare(opts.material);
  return s;
}

/** Answers every turn: a good answer (the expected points) or a useless one. */
async function runToEnd(s: TalkSession, good: (playerName: string) => boolean) {
  for (let i = 0; i < 50 && s.phase === 'answering'; i++) {
    const t = s.turn!;
    const prompt = s.pack!.prompts[s.steps[s.stepIndex].promptIndex];
    const answer = good(t.playerId) ? prompt.expected.join(' and ') : 'I would wait and see';
    await s.act(t.playerId, t.turnId, answer, 'text');
  }
  // the report is written asynchronously after the last answer
  for (let i = 0; i < 20 && s.phase !== 'ended'; i++) await new Promise((r) => setTimeout(r, 5));
  assert.equal(s.phase, 'ended');
}

test('talk: AI builds the session from the material, then the lobby opens', async () => {
  const s = await makeSession();
  assert.equal(s.phase, 'lobby');
  assert.equal(s.pack!.prompts.length, game.prompts);
  assert.equal(s.aiStatus, 'ok');
});

test('talk: custom material from the organiser is used', async () => {
  const s = await makeSession({ material: 'Store opening checklist\n1. Switch on all billing counters before 9 am.\n2. Check that the fire exit door is unlocked.' });
  assert.equal(s.pack!.title, 'Store opening checklist');
  assert.equal(s.pack!.prompts.length, 2);
});

test('talk: good answers pass, bad answers fail, report and CSV are built', async () => {
  const s = await makeSession();
  const [good, bad] = [s.join('Asha'), s.join('Ravi')];
  s.start();
  assert.equal(s.steps.length, game.prompts); // 4 prompts, 2 players -> 2 turns each
  await runToEnd(s, (id) => id === good.id);
  assert.equal(s.result, 'done');
  const rows = s.report!.rows;
  const asha = rows.find((r) => r.name === 'Asha')!;
  const ravi = rows.find((r) => r.name === 'Ravi')!;
  assert.equal(asha.passed, true);
  assert.equal(asha.percent, 100);
  assert.equal(ravi.passed, false);
  assert.equal(ravi.score, 0);
  assert.ok(s.report!.weakPoints.length > 0);
  const csv = s.reportCsv()!;
  assert.match(csv, /Asha/);
  assert.equal(csv.split('\r\n').length, 1 + game.prompts); // header + one row per answer
  assert.deepEqual(s.playerView(bad.id).myResult?.name, 'Ravi');
});

test('talk: more players than prompts -> everyone still gets a turn', async () => {
  const s = await makeSession();
  for (let i = 0; i < 6; i++) s.join(`P${i}`);
  s.start();
  assert.equal(s.steps.length, 6);
  assert.equal(new Set(s.steps.map((x) => x.playerId)).size, 6);
});

test('talk: wrong player, late answers, skip and End game', async () => {
  const s = await makeSession();
  const [a, b] = [s.join('A'), s.join('B')];
  s.start();
  const t = s.turn!;
  await assert.rejects(s.act(b.id, t.turnId, 'x', 'text'), (e: GameError) => e.code === 'not_your_turn');
  s.skip(); // A's turn is skipped -> 0 points, B's turn
  assert.equal(s.turn!.playerId, b.id);
  await s.act(a.id, t.turnId, 'late', 'text'); // stale turn: ignored
  assert.equal(s.checks.length, 1);
  assert.equal(s.checks[0].verdict, 'skipped');
  s.stop();
  assert.equal(s.result, 'stopped');
  assert.ok(s.report, 'ending early still gives a report of what was answered');
  assert.equal(s.report!.rows.find((r) => r.name === 'A')!.max, game.points.correct);
});

test('talk: AI offline -> fallback pack, answers marked unchecked and not counted against people', async () => {
  const down: Llm = { name: 'down', generate: async () => { throw new Error('network down'); } };
  const s = await makeSession({ llm: down });
  assert.equal(s.pack!.title, content.fallback.title);
  assert.equal(s.aiStatus, 'offline');
  s.join('A');
  s.start();
  await s.act(s.turn!.playerId, s.turn!.turnId, 'press the alarm', 'text');
  assert.equal(s.checks[0].verdict, 'unchecked');
  assert.equal(s.checks[0].points, 0);
  s.stop();
  assert.equal(s.report!.rows[0].max, 0);
});

test('talk: nobody joined -> cannot start', async () => {
  const s = await makeSession();
  assert.throws(() => s.start(), (e: GameError) => e.code === 'need_players');
});

// ---------- Group discussion (style: discussion) ----------
const gdGame = loadFile(TalkGameSchema, 'games/placement-gd/game.yaml');
const gdContent = loadFile(TalkContentSchema, 'games/placement-gd/en.yaml');

async function makeDiscussion(material?: string) {
  const s = new TalkSession('GDGD', gdGame, gdContent, {
    appName: 'Test',
    lang,
    llm: createMockLlm(0),
    aiTimeoutMs: 1000,
    onChange: () => {},
    record: () => {},
  });
  made.push(s);
  await s.prepare(material);
  return s;
}

test('discussion: everyone speaks in every round, and a different person opens each round', async () => {
  const s = await makeDiscussion();
  assert.equal(gdGame.style, 'discussion');
  const ids = ['Asha', 'Ravi', 'Meena'].map((n) => s.join(n).id);
  s.start();
  assert.equal(s.steps.length, gdGame.prompts * 3);
  for (let round = 0; round < gdGame.prompts; round++) {
    const turns = s.steps.slice(round * 3, round * 3 + 3);
    assert.deepEqual(turns.map((t) => t.promptIndex), [round, round, round]);
    assert.equal(new Set(turns.map((t) => t.playerId)).size, 3);
    assert.equal(turns[0].playerId, ids[round % 3]);
  }
  // The screen counts rounds, not turns.
  assert.deepEqual(s.hostView('x').prompt && { index: s.hostView('x').prompt!.index, total: s.hostView('x').prompt!.total }, { index: 1, total: gdGame.prompts });
  assert.equal(s.hostView('x').style, 'discussion');
});

test('discussion: the organiser\'s topic becomes the title; strong speakers pass, weak ones do not', async () => {
  const s = await makeDiscussion('Is remote work good for freshers?');
  assert.equal(s.pack!.title, 'Is remote work good for freshers?');
  const strong = s.join('Asha');
  s.join('Ravi');
  s.start();
  await runToEnd(s, (id) => id === strong.id);
  const rows = s.report!.rows;
  assert.equal(rows.find((r) => r.name === 'Asha')!.passed, true);
  assert.equal(rows.find((r) => r.name === 'Ravi')!.passed, false);
  assert.equal(rows.find((r) => r.name === 'Asha')!.answers.length, gdGame.prompts);
});

// ---------- Languages ----------
test('language: Kannada has every spoken line English has, and its content loads', () => {
  const kn = loadLanguage('kn');
  assert.deepEqual(Object.keys(kn.lines).sort(), Object.keys(lang.lines).sort());
  for (const [key, text] of Object.entries(lang.lines)) {
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    assert.deepEqual(vars(kn.lines[key]), vars(text), `placeholders of "${key}"`);
  }
  const content = loadFile(TalkContentSchema, 'games/placement-gd/kn.yaml');
  assert.equal(content.fallback.prompts.length, gdGame.prompts);
});
