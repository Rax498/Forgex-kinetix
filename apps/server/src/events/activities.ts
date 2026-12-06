// The activity library: what the event builder offers. A activity is an engine (events/<engine>/) plus a default
// template (games/<id>/) for its settings and material. Adding a activity: an engine folder, a case in
// events/index.ts, and one entry here (plus tool_<id> texts in languages/<code>.json and its screens).
import type { GameMeta, Range, ActivityId } from '@app/shared';

export interface ActivityDef {
  id: ActivityId;
  icon: string;
  template: string;
  minPlayers: number;
  /** What "count" and "seconds" mean for this activity, and their limits. Defaults come from the template. */
  count: { min: number; max: number };
  seconds: { min: number; max: number };
  /** Host tools the organiser can switch on: buzzer (quiz), world builder (the prompt becomes a world). */
  buzzer: boolean;
  /** The turn timer can be switched off (no time limit). */
  timer: boolean;
  /** The AI judge can be switched off (moderate without scoring). */
  judge: boolean;
  worldBuilder: boolean;
}

export const ACTIVITIES: ActivityDef[] = [
  { id: 'open', icon: 'mic', template: 'open-floor', minPlayers: 1, count: { min: 1, max: 30 }, seconds: { min: 5, max: 180 }, buzzer: false, timer: false, judge: false, worldBuilder: false },
  { id: 'check', icon: 'trophy', template: 'event-quiz', minPlayers: 1, count: { min: 1, max: 12 }, seconds: { min: 10, max: 180 }, buzzer: true, timer: true, judge: true, worldBuilder: false },
  { id: 'discussion', icon: 'messages', template: 'placement-gd', minPlayers: 1, count: { min: 1, max: 5 }, seconds: { min: 20, max: 120 }, buzzer: false, timer: true, judge: true, worldBuilder: false },
  { id: 'auction', icon: 'gavel', template: 'mock-auction', minPlayers: 2, count: { min: 2, max: 20 }, seconds: { min: 5, max: 30 }, buzzer: false, timer: false, judge: false, worldBuilder: false },
  { id: 'quest', icon: 'swords', template: 'dm-quest', minPlayers: 1, count: { min: 1, max: 4 }, seconds: { min: 15, max: 90 }, buzzer: false, timer: true, judge: false, worldBuilder: true },
];

export const activityDef = (id: ActivityId): ActivityDef => ACTIVITIES.find((t) => t.id === id)!;

/** Which activity a template is a block of. */
export function activityOf(meta: GameMeta & { style?: string }): ActivityId | null {
  if (meta.type === 'talk') return meta.style === 'discussion' ? 'discussion' : 'check';
  if (meta.type === 'auction') return 'auction';
  if (meta.type === 'quest') return 'quest';
  if (meta.type === 'open') return 'open';
  return null;
}

export const clamp = (n: number, r: { min: number; max: number }) => Math.min(r.max, Math.max(r.min, Math.round(n)));

export type { Range };
