// Bots play full quest games against the mock AI.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { QuestGameSchema, WorldSchema } from '@app/shared';
import type { Llm } from '../../ai';
import { createMockLlm } from '../../ai/mock';
import { loadFile, loadLanguage } from '../../content/load';
import { GameError } from '../../engine/session';
import { QuestSession } from './session';

const game = loadFile(QuestGameSchema, 'games/dm-quest/game.yaml');
const world = loadFile(WorldSchema, `worlds/${game.world}/en.yaml`);
const lang = loadLanguage('en');

// End every open session so no turn timer keeps the test process alive.
const made: QuestSession[] = [];
after(() => made.forEach((s) => s.stop()));

async function makeSession(opts: { rng?: () => number; llm?: Llm } = {}) {
  const s = new QuestSession('TEST', game, world, {
    appName: 'Test',
    lang,
    llm: opts.llm ?? createMockLlm(0),
    aiTimeoutMs: 1000,
    onChange: () => {},
    record: () => {},
    rng: opts.rng,
  });
  made.push(s);
  await s.prepare();
  return s;
}

function seat(s: QuestSession, n = 3) {
  const heroes = ['warrior', 'trickster', 'seer', 'healer'] as const;
  const players = Array.from({ length: n }, (_, i) => s.join(`P${i + 1}`));
  players.forEach((p, i) => s.handlePlayer(p.id, { type: 'pickHero', hero: heroes[i] }));
  return players;
}

async function playToEnd(s: QuestSession, words = 'search the area') {
  for (let i = 0; i < 50 && s.phase !== 'ended'; i++) {
    const t = s.turn!;
    await s.act(t.playerId, t.turnId, words, 'text');
  }
  assert.equal(s.phase, 'ended');
}

test('quest: lucky bots win the 2-scene demo', async () => {
  const s = await makeSession({ rng: () => 0.99 });
  seat(s);
  s.start();
  await playToEnd(s);
  assert.equal(s.result, 'won');
  assert.equal(s.sceneIndex, 1);
  assert.equal(s.tide, 0);
});

test('quest: unlucky bots lose when the tide reaches the limit', async () => {
  const s = await makeSession({ rng: () => 0 });
  seat(s);
  s.start();
  await playToEnd(s);
  assert.equal(s.result, 'lost');
  assert.equal(s.tide, s.tideLimit);
});

test('quest: late, repeated and wrong-player actions are ignored or rejected', async () => {
  const s = await makeSession({ rng: () => 0.99 });
  const [p1, p2] = seat(s);
  s.start();
  const t = s.turn!;
  await assert.rejects(s.act(p2.id, t.turnId, 'look', 'text'), (e: GameError) => e.code === 'not_your_turn');
  await s.act(p1.id, t.turnId, 'look', 'text');
  const after = s.turn!.turnId;
  await s.act(p1.id, t.turnId, 'look again', 'text'); // stale turnId
  assert.equal(s.turn!.turnId, after);
  assert.equal(s.turn!.playerId, p2.id);
});

test('quest: impossible action gets one retry, then the turn passes', async () => {
  const s = await makeSession();
  const [p1, p2] = seat(s);
  s.start();
  await s.act(p1.id, s.turn!.turnId, 'I fly to the moon', 'text');
  assert.equal(s.turn!.playerId, p1.id);
  await s.act(p1.id, s.turn!.turnId, 'I fly again', 'text');
  assert.equal(s.turn!.playerId, p2.id);
});

test('quest: invalid AI output falls back to a safe line and marks the AI offline', async () => {
  const bad: Llm = { name: 'bad', generate: async () => ({ kind: 'roll', ability: 'magic' }) };
  const s = await makeSession({ llm: bad });
  const [p1, p2] = seat(s);
  s.start();
  await s.act(p1.id, s.turn!.turnId, 'look', 'text');
  assert.equal(s.log.at(-1)!.text, lang.lines.safe);
  assert.equal(s.aiStatus, 'offline');
  assert.equal(s.turn!.playerId, p2.id);
});

test('quest: AI ruling may not take an item the player does not hold', async () => {
  const thief: Llm = {
    name: 'thief',
    generate: async () => ({ kind: 'auto', narration: 'You use the key.', effects: [{ type: 'take_item', item: 'temple_key' }] }),
  };
  const s = await makeSession({ llm: thief });
  const [p1] = seat(s);
  s.start();
  await s.act(p1.id, s.turn!.turnId, 'use the key', 'text');
  assert.equal(s.log.at(-1)!.text, lang.lines.safe);
});

test('quest: player view only marks your own turn; End game stops it', async () => {
  const s = await makeSession();
  const [p1, p2] = seat(s);
  s.start();
  assert.equal(s.playerView(p1.id).yourTurn, true);
  assert.equal(s.playerView(p2.id).yourTurn, false);
  s.skip();
  assert.equal(s.playerView(p2.id).yourTurn, true);
  s.stop();
  assert.equal(s.phase, 'ended');
  assert.equal(s.result, 'stopped');
  assert.equal(s.turn, null);
});
