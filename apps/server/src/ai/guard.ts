// Checks AI output. Anything invalid is rejected (returns null).
import { RulingSchema, type Effect, type Ruling } from '@app/shared';
import type { RulingContext } from './types';

function effectOk(e: Effect, ctx: RulingContext): boolean {
  switch (e.type) {
    case 'give_item':
      return ctx.known.items.includes(e.item);
    case 'take_item':
      return ctx.actor.items.includes(e.item); // no imaginary items
    case 'set_flag':
      return ctx.known.flags.includes(e.flag);
    case 'npc_attitude':
      return ctx.known.npcs.includes(e.npc);
    case 'reveal_lore':
      return ctx.known.lore.includes(e.lore);
  }
}

export function checkRuling(raw: unknown, ctx: RulingContext): Ruling | null {
  const parsed = RulingSchema.safeParse(raw);
  if (!parsed.success) return null;
  const r = parsed.data;
  const effects =
    r.kind === 'roll' ? [...r.onSuccess.effects, ...r.onFailure.effects] : r.kind === 'auto' ? r.effects : [];
  return effects.every((e) => effectOk(e, ctx)) ? r : null;
}
