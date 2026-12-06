// Flexible host: a scripted AI asks for tool actions; code runs only the chosen tools.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { OpenContentSchema, OpenGameSchema, type HostToolId } from '@app/shared';
import type { AiTask, Llm } from '../../ai';
import { loadFile, loadLanguage } from '../../content/load';
import { OpenSession } from './session';
import type { HostAction, HostReply } from './ai';

const game = loadFile(OpenGameSchema, 'games/open-floor/game.yaml');
const content = loadFile(OpenContentSchema, 'games/open-floor/en.yaml');
const lang = loadLanguage('en');
const made: OpenSession[] = [];
after(() => made.forEach((s) => s.stop()));

const act = (tool: HostAction['tool'], extra: Partial<HostAction> = {}): HostAction => ({ tool, target: '', seconds: 0, question: '', options: [], points: 0, sides: 6, ...extra });

/** An AI that answers each host call with the next scripted reply (then plain replies). */
function scripted(replies: HostReply[], seen: string[] = []): Llm {
  return {
    name: 'scripted',
    async generate(t: AiTask<unknown>) {
      if (t.name !== 'open.host') return t.mock();
      seen.push(t.prompt);
      return replies.shift() ?? { say: 'OK!', actions: [] };
    },
  };
}

async function make(tools: HostToolId[], llm: Llm, replies = 20) {
  const s = new OpenSession('OPEN', { ...game, tools, replies }, content, {
    appName: 'T',
    lang,
    llm,
    aiTimeoutMs: 1000,
    onChange: () => {},
    record: () => {},
    rng: () => 0.1,
  });
  made.push(s);
  await s.prepare('Movie quiz: Titanic was directed by James Cameron.');
  return s;
}
const settle = () => new Promise((r) => setTimeout(r, 20));

test('flexible host: with tools, the host opens the part and its actions run (turn, timer, points)', async () => {
  const s = await make(
    ['turns', 'timer', 'judge', 'scoreboard'],
    scripted([
      { say: 'Asha, who directed Titanic?', actions: [act('turn', { target: 'Asha' }), act('timer', { seconds: 20 })] },
      { say: 'Right, James Cameron! Two points.', actions: [act('points', { target: 'asha', points: 2 })] },
    ]),
  );
  const a = s.join('Asha');
  s.join('Ravi');
  s.start();
  await settle();
  assert.equal(s.turn!.playerId, a.id);
  assert.equal(s.turn!.msTotal, 20_000, 'the timer runs for the turn');
  assert.equal(s.playerView(a.id).yourTurn, true);
  await s.act(a.id, 'open', 'James Cameron', 'text');
  await settle();
  assert.equal(s.turn, null, 'the answer ends the turn');
  assert.equal(s.players[0].score, 2);
  assert.equal(s.hostView('u').scores![0].name, 'Asha');
});

test('flexible host: actions for tools that were not chosen are ignored', async () => {
  const s = await make(['turns'], scripted([{ say: 'Points for everyone!', actions: [act('points', { target: 'Asha', points: 5 }), act('toss')] }]));
  s.join('Asha');
  s.start();
  await settle();
  assert.equal(s.players[0].score, 0);
  assert.equal(s.hostView('u').random, null);
  assert.equal(s.hostView('u').scores, null, 'no scoreboard tool: no scoreboard');
});

test('flexible host: buzzer gives the turn to the first buzz; toss and dice come back to the host', async () => {
  const seen: string[] = [];
  const s = await make(
    ['buzzer', 'toss', 'dice'],
    scripted(
      [
        { say: 'First question!', actions: [act('buzzer', { question: 'Who directed Titanic?' })] },
        { say: 'Go ahead, Ravi!', actions: [] },
        { say: 'Let us toss for the next one.', actions: [act('toss')] },
      ],
      seen,
    ),
  );
  const [a, b] = [s.join('Asha'), s.join('Ravi')];
  s.start();
  await settle();
  const id = s.playerView(a.id).buzz!.id;
  assert.equal(s.playerView(a.id).canBuzz, true);
  s.handlePlayer(b.id, { type: 'buzz', buzzId: id });
  s.handlePlayer(a.id, { type: 'buzz', buzzId: id }); // late: ignored
  assert.equal(s.turn!.playerId, b.id);
  await settle();
  await s.act(b.id, 'open', 'James Cameron', 'text');
  await settle();
  assert.equal(s.hostView('u').random!.result, 'Heads', 'rng 0.1 -> heads');
  assert.ok(seen.some((p) => p.includes('Coin toss result: Heads')), 'the host hears the result');
  // the laptop can roll by hand
  s.handleHost({ type: 'hostTool', tool: 'dice' });
  assert.match(s.hostView('u').random!.result, /^1 \/ d6$/);
});

test('flexible host: a poll collects votes and closes when everyone voted', async () => {
  const s = await make(['poll'], scripted([{ say: 'Quick vote!', actions: [act('poll', { question: 'Pizza or biryani?', options: ['Pizza', 'Biryani'] })] }]));
  const [a, b] = [s.join('Asha'), s.join('Ravi')];
  s.start();
  await settle();
  const poll = s.hostView('u').poll!;
  assert.deepEqual(poll.options, ['Pizza', 'Biryani']);
  s.handlePlayer(a.id, { type: 'vote', pollId: poll.id, option: 1 });
  assert.equal(s.playerView(a.id).myVote, 1);
  s.handlePlayer(b.id, { type: 'vote', pollId: poll.id, option: 1 });
  assert.equal(s.hostView('u').poll, null, 'closed');
  assert.ok(s.log.some((l) => /Biryani: 2/.test(l.text)));
});

test('flexible host: end action and the report tool', async () => {
  const s = await make(['report', 'scoreboard'], scripted([{ say: 'That is all for this part!', actions: [act('end')] }]));
  s.join('Asha');
  s.start();
  for (let i = 0; i < 30 && s.phase !== 'ended'; i++) await settle();
  assert.equal(s.phase, 'ended');
  assert.ok(s.report && s.report.length > 0);
});
