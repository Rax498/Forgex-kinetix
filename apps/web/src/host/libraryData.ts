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
  Gamepad2,
  Gavel,
  Gift,
  Globe,
  GraduationCap,
  ListOrdered,
  Megaphone,
  MessagesSquare,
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

// ---------- How the library page groups things (display only) ----------
export interface Group<T> {
  id: string;
  /** Planned items (ids in PLANNED_ACTIVITIES / PLANNED_TOOLS). */
  planned: string[];
  items: T[];
}
/** Starting points by kind of event. */
export const ACTIVITY_GROUPS: Group<ActivityId>[] = [
  { id: 'hosting', items: ['open'], planned: ['qna'] },
  { id: 'training', items: ['check'], planned: ['interview', 'roleplay'] },
  { id: 'discussion', items: ['discussion'], planned: ['pitch', 'jam'] },
  { id: 'games', items: ['quest', 'auction'], planned: ['teamquiz', 'cluehunt', 'storychain', 'mystery'] },
];
/** Host tools by what they do. */
export const TOOL_GROUPS: Group<HostToolId>[] = [
  { id: 'event', items: EVENT_TOOLS, planned: ['announcer', 'checkin'] },
  { id: 'room', items: ['turns', 'timer', 'buzzer', 'poll'], planned: ['teammaker'] },
  { id: 'score', items: ['judge', 'scoreboard', 'report'], planned: ['pulse'] },
  { id: 'play', items: ['toss', 'dice', 'worldbuilder', 'bidclock'], planned: ['luckydraw'] },
];
export const GROUP_ICONS: Record<string, LucideIcon> = {
  hosting: Mic,
  training: GraduationCap,
  discussion: MessagesSquare,
  games: Gamepad2,
  event: Sparkles,
  room: Timer,
  score: Trophy,
  play: Coins,
};

/** The library page asks the builder to open with an activity added (passed through sessionStorage). */
export const ADD_ACTIVITY_KEY = 'builder-add-activity';
