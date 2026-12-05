import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QuestGameSchema } from '@app/shared';
import { loadFile } from '../../content/load';
import { resolveRoll, rollDie, tideLimit, tideLost } from './rules';

const rules = loadFile(QuestGameSchema, 'games/dm-quest/game.yaml').rules;

test('d20 stays in 1..20', () => {
  assert.equal(rollDie(20, () => 0), 1);
  assert.equal(rollDie(20, () => 0.9999), 20);
});

test('needed: easy 6, medium 10, hard 14', () => {
  assert.equal(resolveRoll({ d20: 6, strong: false, helped: false, difficulty: 'easy', rules }).success, true);
  assert.equal(resolveRoll({ d20: 9, strong: false, helped: false, difficulty: 'medium', rules }).success, false);
  assert.equal(resolveRoll({ d20: 14, strong: false, helped: false, difficulty: 'hard', rules }).success, true);
});

test('+3 strong ability, +2 helped', () => {
  const r = resolveRoll({ d20: 5, strong: true, helped: true, difficulty: 'medium', rules });
  assert.equal(r.bonus, 5);
  assert.equal(r.total, 10);
  assert.equal(r.success, true);
});

test('tide limit is players + 4', () => {
  assert.equal(tideLimit(3, rules.tideExtra), 7);
  assert.equal(tideLost(6, 7), false);
  assert.equal(tideLost(7, 7), true);
});
