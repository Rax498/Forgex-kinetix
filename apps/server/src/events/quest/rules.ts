// Quest rules: dice, tide, effects. Pure functions, no I/O.
import type { Difficulty, Effect, QuestGame } from '@app/shared';
import type { Rng } from '../../engine/session';

export const rollDie = (sides: number, rng: Rng = Math.random): number => 1 + Math.floor(rng() * sides);

export function resolveRoll(opts: {
  d20: number;
  strong: boolean;
  helped: boolean;
  difficulty: Difficulty;
  rules: QuestGame['rules'];
}) {
  const { d20, strong, helped, difficulty, rules } = opts;
  const bonus = (strong ? rules.strongBonus : 0) + (helped ? rules.helpBonus : 0);
  const total = d20 + bonus;
  const needed = rules.needed[difficulty];
  return { d20, bonus, total, needed, success: total >= needed };
}

/** Tide limit = players + extra. Reaching it loses the game. */
export const tideLimit = (players: number, extra: number): number => players + extra;
export const tideLost = (tide: number, limit: number): boolean => tide >= limit;

export interface EffectState {
  players: { items: string[] }[];
  flags: Set<string>;
  lore: Set<string>;
  npcAttitudes: Record<string, string>;
}

/** Applies already-validated effects. Hearts and tide are never changed here. */
export function applyEffects(state: EffectState, actor: { items: string[] }, effects: Effect[]): void {
  for (const e of effects) {
    switch (e.type) {
      case 'give_item':
        if (!state.players.some((p) => p.items.includes(e.item))) actor.items.push(e.item);
        break;
      case 'take_item':
        actor.items = actor.items.filter((i) => i !== e.item);
        break;
      case 'set_flag':
        state.flags.add(e.flag);
        break;
      case 'npc_attitude':
        state.npcAttitudes[e.npc] = e.attitude;
        break;
      case 'reveal_lore':
        state.lore.add(e.lore);
        break;
    }
  }
}
