// The library as the screens show it. Starting points (activities) come from GET /api/library. Host tools:
// part tools can be added to any part (nothing is locked; starting points only pre-select them); event tools
// work for the whole event. Texts: activity_<id>, htool_<id>, planned_<id> in languages/<code>.json.
import {
  Bell,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Cloud,
  Coins,
  Dices,
  Gavel,
  Gift,
  Globe,
  ListOrdered,
  Megaphone,
  Mic,
  Scale,
  Shuffle,
  Sparkles,
  Timer,
  Trophy,
  UserRound,
  Vote,
  type LucideIcon,
} from 'lucide-react';
import { HOST_TOOL_IDS, PRESET_TOOLS, type ActivityId, type HostToolId as PartToolId } from '@app/shared';

export type EventToolId = 'persona' | 'voice' | 'clock' | 'planner';
export type HostToolId = PartToolId | EventToolId;

const ICONS: Record<HostToolId, LucideIcon> = {
  turns: ListOrdered,
  timer: Timer,
  buzzer: Bell,
  judge: Scale,
  scoreboard: Trophy,
  toss: Coins,
  dice: Dices,
  poll: Vote,
  worldbuilder: Globe,
  report: ClipboardList,
  bidclock: Gavel,
  persona: UserRound,
  voice: Mic,
  clock: Clock,
  planner: Sparkles,
};
export const toolIcon = (id: HostToolId) => ICONS[id];

/** Tools a part can use, in the order the builder shows them. The bid clock only works in the auction. */
export const PART_TOOLS: PartToolId[] = [...HOST_TOOL_IDS];
export const EVENT_TOOLS: EventToolId[] = ['persona', 'voice', 'clock', 'planner'];

/** What each starting point pre-selects (the organiser can change all of it). */
export const ACTIVITY_TOOLS: Record<ActivityId, PartToolId[]> = PRESET_TOOLS;

/** Not built yet. `next`: the ones to build first (plan 4.7). Icons are names from icons.tsx. */
export const PLANNED_ACTIVITIES: { id: string; icon: string; next?: boolean }[] = [
  { id: 'interview', icon: 'user-check', next: true },
  { id: 'qna', icon: 'question', next: true },
  { id: 'roleplay', icon: 'drama' },
  { id: 'jam', icon: 'timer' },
  { id: 'pitch', icon: 'presentation' },
  { id: 'teamquiz', icon: 'users' },
  { id: 'cluehunt', icon: 'map' },
  { id: 'storychain', icon: 'book-open' },
  { id: 'mystery', icon: 'search' },
];
export const PLANNED_TOOLS: { id: string; icon: LucideIcon; next?: boolean }[] = [
  { id: 'luckydraw', icon: Gift, next: true },
  { id: 'teammaker', icon: Shuffle },
  { id: 'announcer', icon: Megaphone },
  { id: 'pulse', icon: Cloud },
  { id: 'checkin', icon: ClipboardCheck },
];

/** The library page asks the builder to open with an activity added (passed through sessionStorage). */
export const ADD_ACTIVITY_KEY = 'builder-add-activity';
