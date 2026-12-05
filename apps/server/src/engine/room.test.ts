// Bots play full games against the mock AI.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createMockLlm } from '../ai/mock';
import type { Llm } from '../ai';
import { loadContent } from '../content/load';
import { GameError, Room } from './room';
import { playerView } from './views';

const content = loadContent('dm-quest', 'en');

// Skip every open room to the end so no turn timer keeps the test process alive.
const made: Room[] = [];
after(() => {
  for (const r of made) for (let i = 0; i < 50 && r.phase !== 'ended' && r.phase !== 'lobby'; i++) r.skip();
});

function makeRoom(opts: { rng?: () => number; llm?: Llm } = {}) {
  const room = new Room('TEST', {
    ...content,
    appName: 'Test',
    theme: 'dungeon',
    llm: opts.llm ?? createMockLlm(content.lang, 0),
    aiTimeoutMs: 1000,
    onChange: () => {},
    record: () => {},
    rng: opts.rng,
  });
  made.push(room);
  return room;
}

function seat(room: Room, n = 3) {
  const heroes = ['warrior', 'trickster', 'seer', 'healer'] as const;
  const players = Array.from({ length: n }, (_, i) => room.join(`P${i + 1}`));
  players.forEach((p, i) => room.pickHero(p.id, heroes[i]));
  return players;
}

async function playToEnd(room: Room, words = 'search the area') {
  for (let i = 0; i < 50 && room.phase !== 'ended'; i++) {
    const t = room.turn!;
    await room.act(t.playerId, t.turnId, words, 'text');
  }
  assert.equal(room.phase, 'ended');
}

test('lucky bots win the 2-scene demo', async () => {
  const room = makeRoom({ rng: () => 0.99 });
  seat(room);
  room.start();
  await playToEnd(room);
  assert.equal(room.result, 'won');
  assert.equal(room.sceneIndex, 1);
  assert.equal(room.tide, 0);
});

test('unlucky bots lose when the tide reaches the limit', async () => {
  const room = makeRoom({ rng: () => 0 });
  seat(room);
  room.start();
  await playToEnd(room);
  assert.equal(room.result, 'lost');
  assert.equal(room.tide, room.tideLimit);
});

test('late, repeated and wrong-player actions are ignored or rejected', async () => {
  const room = makeRoom({ rng: () => 0.99 });
  const [p1, p2] = seat(room);
  room.start();
  const t = room.turn!;
  await assert.rejects(room.act(p2.id, t.turnId, 'look', 'text'), (e: GameError) => e.code === 'not_your_turn');
  await room.act(p1.id, t.turnId, 'look', 'text');
  const after = room.turn!.turnId;
  await room.act(p1.id, t.turnId, 'look again', 'text'); // stale turnId
  assert.equal(room.turn!.turnId, after);
  assert.equal(room.turn!.playerId, p2.id);
});

test('impossible action gets one retry, then the turn passes', async () => {
  const room = makeRoom();
  const [p1, p2] = seat(room);
  room.start();
  await room.act(p1.id, room.turn!.turnId, 'I fly to the moon', 'text');
  assert.equal(room.turn!.playerId, p1.id);
  await room.act(p1.id, room.turn!.turnId, 'I fly again', 'text');
  assert.equal(room.turn!.playerId, p2.id);
});

test('invalid AI output falls back to a safe line', async () => {
  const bad: Llm = { name: 'bad', rule: async () => ({ kind: 'roll', ability: 'magic' }) };
  const room = makeRoom({ llm: bad });
  const [p1, p2] = seat(room);
  room.start();
  await room.act(p1.id, room.turn!.turnId, 'look', 'text');
  assert.equal(room.log.at(-1)!.text, content.lang.lines.safe);
  assert.equal(room.turn!.playerId, p2.id);
});

test('AI ruling may not take an item the player does not hold', async () => {
  const thief: Llm = {
    name: 'thief',
    rule: async () => ({ kind: 'auto', narration: 'You use the key.', effects: [{ type: 'take_item', item: 'temple_key' }] }),
  };
  const room = makeRoom({ llm: thief });
  const [p1] = seat(room);
  room.start();
  await room.act(p1.id, room.turn!.turnId, 'use the key', 'text');
  assert.equal(room.log.at(-1)!.text, content.lang.lines.safe);
});

test('player view only marks your own turn', () => {
  const room = makeRoom();
  const [p1, p2] = seat(room);
  room.start();
  assert.equal(playerView(room, p1.id).yourTurn, true);
  assert.equal(playerView(room, p2.id).yourTurn, false);
  room.skip();
  assert.equal(playerView(room, p2.id).yourTurn, true);
});
