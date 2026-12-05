// One icon per host module, shared by the home, setup and live-rooms screens.
import { CalendarDays, Gamepad2, GraduationCap, MessagesSquare, type LucideIcon } from 'lucide-react';
import type { Module } from '@app/shared';

export const MODULE_ICONS: Record<Module, LucideIcon> = {
  learning: GraduationCap,
  social: MessagesSquare,
  gaming: Gamepad2,
  event: CalendarDays,
};
