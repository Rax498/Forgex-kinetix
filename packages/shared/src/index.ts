// Shared contract between server and web.
export * from './common';
export * from './quest';
export * from './talk';

import type { QuestHostView, QuestPlayerView } from './quest';
import type { TalkHostView, TalkPlayerView } from './talk';

export type HostView = QuestHostView | TalkHostView;
export type PlayerView = QuestPlayerView | TalkPlayerView;

export type ServerMessage =
  | { type: 'roomCreated'; roomId: string; hostKey: string }
  | { type: 'joined'; roomId: string; playerId: string }
  | { type: 'view'; view: HostView | PlayerView }
  | { type: 'error'; code: string };
