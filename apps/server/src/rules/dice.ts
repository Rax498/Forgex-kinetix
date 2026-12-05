// Dice and roll results. Pure functions.
import type { Difficulty, Game } from '@app/shared';

export type Rng = () => number;

export const rollDie = (sides: number, rng: Rng = Math.random): number => 1 + Math.floor(rng() * sides);

export function resolveRoll(opts: {
  d20: number;
  strong: boolean;
  helped: boolean;
  difficulty: Difficulty;
  rules: Game['rules'];
}) {
  const { d20, strong, helped, difficulty, rules } = opts;
  const bonus = (strong ? rules.strongBonus : 0) + (helped ? rules.helpBonus : 0);
  const total = d20 + bonus;
  const needed = rules.needed[difficulty];
  return { d20, bonus, total, needed, success: total >= needed };
}
