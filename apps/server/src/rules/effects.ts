// Applies already-validated effects. Hearts and tide are never changed here.
import type { Effect } from '@app/shared';

export interface EffectPlayer {
  items: string[];
}
export interface EffectState {
  players: EffectPlayer[];
  flags: Set<string>;
  lore: Set<string>;
  npcAttitudes: Record<string, string>;
}

export function applyEffects(state: EffectState, actor: EffectPlayer, effects: Effect[]): void {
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
