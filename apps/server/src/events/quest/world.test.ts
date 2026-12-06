// World builder: a good AI reply becomes a checked World; a bad one falls back to the hand-written world.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QuestGameSchema, WorldSchema } from '@app/shared';
import type { Llm } from '../../ai';
import { loadFile, loadLanguage } from '../../content/load';
import { QuestSession } from './session';
import { toWorld } from './world';

const base = loadFile(WorldSchema, 'worlds/village/en.yaml');
const game = loadFile(QuestGameSchema, 'games/dm-quest/game.yaml');
const lang = loadLanguage('en');

const scene = (n: number) => ({
  title: `Deck ${n}`,
  goal: `Reach deck ${n + 1}`,
  situation: 'Red lights flash. The air is thin.',
  ideas: ['Open the hatch', 'Ask the robot', 'Climb the shaft'],
  seerClue: 'The robot knows the code.',
});
const reply = {
  title: 'Station Zero',
  intro: 'The space station is falling. The heroes must reach the escape pods.',
  heroes: {
    warrior: { name: 'Pilot', description: 'Tough and steady.' },
    trickster: { name: 'Hacker', description: 'Fast fingers.' },
    healer: { name: 'Medic', description: 'Keeps everyone breathing.' },
    seer: { name: 'Navigator', description: 'Reads the stars.' },
  },
  items: [{ name: 'Access card' }, { name: 'Access card' }],
  characters: [{ name: 'Robot R-7' }],
  secrets: [{ name: 'The captain sabotaged the engine.' }],
  markers: [{ name: 'The alarm is on' }],
  scenes: [scene(1), scene(2)],
};

test('world builder: an AI world becomes a checked world with code ids and the code hero powers', () => {
  const w = toWorld(reply, 2, base)!;
  assert.ok(w);
  assert.equal(w.title, 'Station Zero');
  assert.deepEqual(Object.keys(w.items), ['access_card', 'access_card_2']);
  assert.deepEqual(Object.keys(w.npcs), ['robot_r_7']);
  assert.equal(w.heroes.warrior.name, 'Pilot');
  assert.match(w.heroes.warrior.description, /^Tough and steady\. Power: stop a friend losing a heart/);
  assert.equal(w.heroes.seer.icon, base.heroes.seer.icon);
  assert.deepEqual(w.scenes.map((s) => s.id), ['scene_1', 'scene_2']);
});

test('world builder: too few scenes or missing ideas are refused', () => {
  assert.equal(toWorld({ ...reply, scenes: [scene(1)] }, 2, base), null);
  assert.equal(toWorld({ ...reply, scenes: [scene(1), { ...scene(2), ideas: ['one'] }] }, 2, base), null);
  assert.equal(toWorld(null, 2, base), null);
});

test('world builder: a prompt builds the world in prepare; a bad reply keeps the village', async () => {
  const good: Llm = { name: 'good', generate: async () => reply };
  const s = new QuestSession('W1', { ...game }, base, { appName: 'T', lang, llm: good, aiTimeoutMs: 1000, onChange: () => {}, record: () => {} });
  await s.prepare('A space station is falling apart');
  assert.equal(s.phase, 'lobby');
  assert.equal(s.world.title, 'Station Zero');
  assert.equal(s.hostView('u').heroes[0].name, 'Pilot');

  const bad: Llm = { name: 'bad', generate: async () => ({ nonsense: true }) };
  const v = new QuestSession('W2', { ...game }, base, { appName: 'T', lang, llm: bad, aiTimeoutMs: 1000, onChange: () => {}, record: () => {} });
  await v.prepare('Something');
  assert.equal(v.world.title, base.title);
  assert.equal(v.aiStatus, 'offline');

  const none = new QuestSession('W3', { ...game }, base, { appName: 'T', lang, llm: bad, aiTimeoutMs: 1000, onChange: () => {}, record: () => {} });
  await none.prepare();
  assert.equal(none.world.title, base.title, 'no prompt: no AI call, the village');
  assert.equal(none.aiStatus, 'ok');
});
