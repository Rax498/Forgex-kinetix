// Bots run custom events (shows) against the mock AI: blocks in order, people copied in, the clock.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { ShowSpecSchema, type ShowSpecInput } from '@app/shared';
import type { AiTask, Llm } from '../../ai';
import { createMockLlm } from '../../ai/mock';
import { loadLanguage } from '../../content/load';
import { GameError } from '../../engine/session';
import { loadCatalog } from '../index';
import { QuestSession } from '../quest/session';
import { OpenSession } from '../open/session';
import { TalkSession } from '../talk/session';
import { ShowSession } from './session';

const lang = loadLanguage('en');
const catalog = loadCatalog('en');
const made: ShowSession[] = [];
after(() => made.forEach((s) => s.stop()));

async function makeShow(spec: ShowSpecInput, llm: Llm = createMockLlm(0)) {
  const s = new ShowSession('SHOW', ShowSpecSchema.parse(spec), catalog, {
    appName: 'Test',
    lang,
    llm,
    aiTimeoutMs: 1000,
    onChange: () => {},
    record: () => {},
    rng: () => 0.99,
  });
  made.push(s);
  await s.prepare();
  return s;
}

const persona = { name: 'Meera', style: 'Calm and kind' };
const block = (s: ShowSession) => s.blocks[s.index].session;
const wait = async (ok: () => boolean) => {
  for (let i = 0; i < 50 && !ok(); i++) await new Promise((r) => setTimeout(r, 5));
};

/** Plays the running block to its end: good answers in talk blocks, any action in the quest. */
async function playBlock(s: ShowSession) {
  const b = block(s);
  for (let i = 0; i < 60 && s.phase === 'running' && b.turn; i++) {
    const t = b.turn;
    let text = 'search the area';
    if (b instanceof TalkSession) text = b.pack!.prompts[b.steps[b.stepIndex].promptIndex].expected.join(' and ');
    await s.act(t.playerId, t.turnId, text, 'text');
  }
  await wait(() => s.phase !== 'running');
}

test('show: three blocks run in order with the same people, then a leaderboard', async () => {
  const s = await makeShow({
    title: 'Placement Day',
    persona,
    blocks: [
      { activity: 'check', count: 2, minutes: 3 },
      { activity: 'discussion', count: 1, minutes: 4 },
      { activity: 'quest', count: 1, minutes: 5 },
    ],
  });
  assert.equal(s.phase, 'lobby');
  assert.equal(s.meta.maxPlayers, 4, 'a quest block limits the room to 4');
  const [a, b] = [s.join('Asha'), s.join('Ravi')];
  for (const x of s.blocks) assert.deepEqual(x.session.players.map((p) => p.id), [a.id, b.id]);

  s.start();
  assert.match(s.log.map((l) => l.text).join(' '), /Meera/);
  assert.equal(s.hostView('u').show!.blocks[0].status, 'live');
  await playBlock(s);
  assert.equal(s.phase, 'between');
  const v = s.hostView('u');
  assert.equal(v.phase, 'ended', 'between blocks the screen shows the block end (report)');
  assert.equal(v.show!.between, true);
  assert.ok(v.show!.leaderboard[0].score > 0);

  s.start(); // next block
  assert.equal(s.index, 1);
  await playBlock(s);
  assert.equal(s.phase, 'between');

  s.start();
  assert.ok(block(s) instanceof QuestSession);
  assert.ok((block(s) as QuestSession).players.every((p) => p.hero), 'heroes given automatically');
  await playBlock(s);
  assert.equal(s.phase, 'ended');
  assert.equal(s.result, 'done');
  const said = s.log.map((l) => l.text).join(' ');
  assert.match(said, /heroes have (won|lost)/, "the quest's own result is said");
  assert.match(said, /wrap on Placement Day/);
  assert.doesNotMatch(said, /end of the session/);
  const end = s.hostView('u');
  assert.equal(end.show!.blocks.every((x) => x.status === 'done'), true);
  assert.equal(end.show!.leaderboard.length, 2);
  // Player views carry the show too
  assert.equal(s.playerView(a.id).show!.title, 'Placement Day');
});

test('show: the persona goes into every AI call', async () => {
  const seen: string[] = [];
  const mock = createMockLlm(0);
  const spy: Llm = { name: 'spy', generate: (t: AiTask<unknown>) => (seen.push(t.system), mock.generate(t)) };
  await makeShow({ title: 'T', persona, blocks: [{ activity: 'check', count: 1 }, { activity: 'auction', count: 2 }] }, spy);
  assert.ok(seen.length >= 2);
  assert.ok(seen.every((sys) => sys.startsWith('You are Meera, the host')));
});

test('show: an auction block needs two people; the host can skip, drop and move blocks', async () => {
  const s = await makeShow({
    title: 'Fest',
    persona,
    blocks: [{ activity: 'auction', count: 2 }, { activity: 'check', count: 1 }, { activity: 'discussion', count: 1 }],
  });
  s.join('Asha');
  assert.throws(() => s.start(), (e: GameError) => e.code === 'need_two_teams');
  s.join('Ravi');
  s.start();
  s.handleHost({ type: 'moveBlock', index: 1, dir: 1 }); // discussion before check
  assert.equal(s.blocks[1].spec.activity, 'discussion');
  s.handleHost({ type: 'moveBlock', index: 0, dir: 1 }); // the live block can't move
  assert.equal(s.blocks[0].spec.activity, 'auction');
  s.handleHost({ type: 'skipBlock' });
  assert.equal(s.phase, 'between');
  s.handleHost({ type: 'dropBlock', index: 1 });
  s.start();
  assert.equal(block(s) instanceof TalkSession && (block(s) as TalkSession).game.style, 'check');
  await playBlock(s);
  assert.equal(s.phase, 'ended');
  assert.deepEqual(s.hostView('u').show!.blocks.map((b) => b.status), ['done', 'dropped', 'done']);
});

test('show: when a block runs late, the clock proposes changes and Apply changes the next block', async () => {
  const s = await makeShow({
    title: 'Late',
    persona,
    blocks: [
      { activity: 'check', count: 1, minutes: 1 },
      { activity: 'check', count: 4, minutes: 8 },
      { activity: 'discussion', count: 1, minutes: 3, optional: true },
    ],
  });
  s.join('Asha');
  s.start();
  s.startedAt! -= 6 * 60_000; // pretend the first block took 6 minutes, 5 more than planned
  s.blocks[0].startedAt! -= 6 * 60_000;
  await playBlock(s);
  assert.equal(s.phase, 'between');
  const info = s.hostView('u').show!;
  assert.ok(info.clock!.behind >= 5);
  const trim = info.changes.find((c) => c.kind === 'trim');
  assert.ok(trim, 'proposes fewer situations in the next block');
  assert.equal(trim.block, 1);
  assert.ok(trim.to < 4);
  s.handleHost({ type: 'applyChange', id: trim.id });
  assert.equal((s.blocks[1].session as TalkSession).pack!.prompts.length, trim.to);
  assert.equal(s.hostView('u').show!.blocks[1].count, trim.to);
  assert.match(s.log.at(-1)!.text, /instead of 4/);
});

test('show: End game stops the running block and ends the show', async () => {
  const s = await makeShow({ title: 'Stop', persona, blocks: [{ activity: 'check', count: 2 }, { activity: 'check', count: 1 }] });
  s.join('Asha');
  s.start();
  s.stop();
  assert.equal(s.phase, 'ended');
  assert.equal(s.result, 'stopped');
  assert.equal(s.blocks[0].session.phase, 'ended');
  assert.equal(s.blocks[1].session.phase, 'lobby');
});

test('draft: an AI draft becomes a valid event; unknown activities dropped, numbers kept in limits', async () => {
  const { toSpec } = await import('./draft');
  const spec = toSpec(
    {
      title: 'Fresher Night',
      persona: { name: 'Riya', style: 'Upbeat' },
      blocks: [
        { activity: 'check', template: 'nope', title: 'Quiz', prompt: '1. A fact.', count: 99, seconds: 1, minutes: 5, optional: false, buzzer: true },
        { activity: 'karaoke', template: '', title: 'X', prompt: '', count: 1, seconds: 10, minutes: 5, optional: false, buzzer: false },
        { activity: 'discussion', template: 'debate-night', title: 'Debate', prompt: 'Topic', count: 2, seconds: 40, minutes: 6, optional: true, buzzer: true },
      ],
    },
    'en',
    catalog,
  )!;
  assert.ok(spec);
  assert.deepEqual(spec.blocks.map((b) => b.activity), ['check', 'discussion']);
  assert.equal(spec.blocks[0].count, 12, 'clamped to the max');
  assert.equal(spec.blocks[0].seconds, 10, 'clamped to the min');
  assert.equal(spec.blocks[0].template, 'event-quiz', 'unknown template -> the default');
  assert.equal(spec.blocks[0].buzzer, true);
  assert.equal(spec.blocks[1].template, 'debate-night');
  assert.equal(spec.blocks[1].buzzer, false, 'no buzzer for a discussion');
  assert.equal(toSpec({ title: 'x', persona: { name: 'A', style: '' }, blocks: [] }, 'en', catalog), null);
});

test('show: a buzzer block runs the quiz with buzzers', async () => {
  const s = await makeShow({ title: 'B', persona, blocks: [{ activity: 'check', count: 1, buzzer: true }] });
  const a = s.join('Asha');
  s.start();
  assert.equal(s.hostView('u').phase, 'buzzing');
  const v = s.playerView(a.id);
  assert.ok(v.kind === 'talk' && v.canBuzz);
  s.handlePlayer(a.id, { type: 'buzz', buzzId: (v as { buzz: { id: string } }).buzz.id });
  assert.equal(block(s).turn!.playerId, a.id);
  assert.equal(s.turn!.playerId, a.id, 'the show mirrors the turn');
});

test('show: event details go into every AI call, and a quiz with no prompt is written from them', async () => {
  const seen: { system: string; prompt: string }[] = [];
  const mock = createMockLlm(0);
  const spy: Llm = { name: 'spy', generate: (t: AiTask<unknown>) => (seen.push({ system: t.system, prompt: t.prompt }), mock.generate(t)) };
  const reference = 'Techfest 2026 at our college\n1. The hackathon starts at 10 am in the main auditorium.\n2. Lunch is served at 1 pm in the open-air canteen.';
  const s = await makeShow({ title: 'Fest', persona, reference, blocks: [{ activity: 'check', count: 2 }] }, spy);
  assert.ok(seen.length >= 1);
  assert.ok(seen.every((x) => x.system.includes('<event_details>') && x.system.includes('main auditorium')));
  assert.match(seen[0].prompt, /hackathon starts at 10 am/, 'the quiz is built from the event details');
  assert.equal((s.blocks[0].session as TalkSession).pack!.title, 'Techfest 2026 at our college');
});

test('show: each spoken line is written to the log file once', async () => {
  const lines: string[] = [];
  const s = new ShowSession('LOG1', ShowSpecSchema.parse({ title: 'L', persona, blocks: [{ activity: 'check', count: 1 }] }), catalog, {
    appName: 'Test',
    lang,
    llm: createMockLlm(0),
    aiTimeoutMs: 1000,
    onChange: () => {},
    record: (_id, e) => e.t === 'say' && lines.push(String(e.text)),
  });
  made.push(s);
  await s.prepare();
  s.join('Asha');
  s.start();
  assert.ok(lines.length >= 3);
  assert.equal(new Set(lines).size, lines.length);
});

test('host tools: turn timer off = no time limit; world builder off = the ready story', async () => {
  const s = await makeShow({
    title: 'Tools',
    persona,
    blocks: [
      { activity: 'check', count: 1, timer: false },
      { activity: 'quest', count: 1, material: 'A space station', worldBuilder: false },
    ],
  });
  s.join('Asha');
  s.start();
  const v = s.hostView('u');
  assert.equal(v.turn!.msTotal, 0, 'no clock on screen');
  assert.equal(v.show!.blocks[0].timer, false);
  assert.equal((s.blocks[1].session as QuestSession).world.title, 'The Angry Sea Spirit', 'prompt ignored: the village');
  // nothing times out; the host moves on with Skip
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(s.phase, 'running');
  s.skip();
  await wait(() => s.phase !== 'running');
  assert.equal(s.phase, 'between');
});

test('host tools: world builder on builds the world from the prompt (mock: the prompt becomes the title)', async () => {
  const s = await makeShow({ title: 'W', persona, blocks: [{ activity: 'quest', count: 1, material: 'Space station Zero' }] });
  assert.equal((s.blocks[0].session as QuestSession).world.title, 'Space station Zero');
});

test('open floor: anyone talks at any time, the host replies in turn, ends after N replies', async () => {
  const s = await makeShow({ title: 'Hangout', persona, blocks: [{ activity: 'open', count: 2 }] });
  const [a, b] = [s.join('Asha'), s.join('Ravi')];
  s.start();
  assert.equal(s.openFloor, true);
  const v = s.playerView(a.id);
  assert.ok(v.kind === 'open' && v.canSend);
  await s.act(a.id, 'open', 'Hi Meera! What is the plan today?', 'text');
  const h = s.hostView('u');
  assert.ok(h.kind === 'open');
  assert.deepEqual(h.messages.map((m) => m.name), ['Asha', null], 'message, then the host reply');
  await s.act('', 'open', 'Someone speaking at the laptop', 'voice');
  await wait(() => s.phase === 'ended');
  assert.equal(s.phase, 'ended', 'ends after 2 replies');
  void b;
});

test('AI judge off: no AI call per answer, nothing scored, report lists answers only', async () => {
  const names: string[] = [];
  const mock = createMockLlm(0);
  const spy: Llm = { name: 'spy', generate: (t: AiTask<unknown>) => (names.push(t.name), mock.generate(t)) };
  const s = await makeShow({ title: 'GD', persona, blocks: [{ activity: 'discussion', count: 1, judge: false, material: 'Phones in class?' }] }, spy);
  const a = s.join('Asha');
  s.start();
  await s.act(a.id, s.turn!.turnId, 'I think phones help learning.', 'text');
  await wait(() => s.phase !== 'running');
  assert.equal(names.filter((n) => n === 'talk.checkAnswer').length, 0);
  const talk = s.blocks[0].session as TalkSession;
  assert.equal(talk.report!.scored, false);
  assert.equal(talk.players[0].score, 0);
  assert.match(s.log.map((l) => l.text).join(' '), /Thank you, Asha/);
});

test('empty prompts never bring in example content: the GD gets a topic for this event', async () => {
  const s = await makeShow({ title: 'Robotics Club Meetup', persona, blocks: [{ activity: 'discussion', count: 1 }] });
  const title = (s.blocks[0].session as TalkSession).pack!.title;
  assert.doesNotMatch(title, /hire for skills/, 'not the example topic');
  assert.match(title, /Robotics Club Meetup/, 'mock: built from the event, not the example');
});

test('no locked tools: changing a starting point tools runs it on the flexible host; matching tools keep the engine', async () => {
  const s = await makeShow({
    title: 'Mix',
    persona,
    blocks: [
      { activity: 'check', material: '1. Mars is the red planet.', count: 2 },
      { activity: 'check', material: '1. Mars is the red planet.', count: 2, tools: ['turns', 'judge', 'scoreboard', 'toss'] },
      { activity: 'discussion', tools: ['turns', 'timer'] },
      { activity: 'open', tools: ['poll', 'dice'] },
    ],
  });
  const info = s.hostView('u').show!;
  assert.deepEqual(info.blocks.map((b) => b.engine), [true, false, false, false]);
  assert.ok(s.blocks[0].session instanceof TalkSession);
  assert.ok(s.blocks[1].session instanceof OpenSession);
  assert.deepEqual((s.blocks[1].session as OpenSession).tools, ['turns', 'judge', 'scoreboard', 'toss']);
  assert.deepEqual(info.blocks[3].tools, ['poll', 'dice']);
});
