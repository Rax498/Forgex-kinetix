// Icons: one set (lucide) for the whole app. Events name their icon in games/<id>/game.yaml.
import {
  BarChart3,
  Bell,
  Blocks,
  BookOpen,
  ClipboardCheck,
  Cloud,
  Drama,
  Gift,
  Map,
  Megaphone,
  MessageCircleQuestion,
  Presentation,
  Search,
  Shuffle,
  Timer,
  UserRoundCheck,
  Users,
  Dices,
  FireExtinguisher,
  Gamepad2,
  Gavel,
  GraduationCap,
  MessagesSquare,
  Swords,
  Trophy,
  type LucideIcon,
} from 'lucide-react';

/** Names an event may use for `icon:`. Add a line here to offer another one. */
const EVENT_ICONS: Record<string, LucideIcon> = {
  blocks: Blocks,
  // planned tools (tool library)
  'bar-chart': BarChart3,
  bell: Bell,
  'book-open': BookOpen,
  'clipboard-check': ClipboardCheck,
  cloud: Cloud,
  drama: Drama,
  gift: Gift,
  map: Map,
  megaphone: Megaphone,
  question: MessageCircleQuestion,
  presentation: Presentation,
  search: Search,
  shuffle: Shuffle,
  timer: Timer,
  'user-check': UserRoundCheck,
  users: Users,
  dices: Dices,
  'fire-extinguisher': FireExtinguisher,
  gamepad: Gamepad2,
  gavel: Gavel,
  'graduation-cap': GraduationCap,
  messages: MessagesSquare,
  swords: Swords,
  trophy: Trophy,
};

export function EventIcon({ name, className = 'size-5' }: { name: string; className?: string }) {
  const Icon = EVENT_ICONS[name] ?? Dices;
  return <Icon className={className} aria-hidden />;
}

/** An event's icon on a tinted square. */
export function IconTile({ name, size = 'md' }: { name: string; size?: 'md' | 'lg' }) {
  const box = size === 'lg' ? 'size-14' : 'size-11';
  return (
    <span className={`grid shrink-0 place-items-center rounded-field bg-primary/10 text-primary ${box}`}>
      <EventIcon name={name} className={size === 'lg' ? 'size-7' : 'size-5'} />
    </span>
  );
}
