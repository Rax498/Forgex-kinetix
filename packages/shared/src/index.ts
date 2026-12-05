// Shared contract between server and web.
export * from './common';
export * from './quest';
export * from './talk';
export * from './auction';

import type { QuestHostView, QuestPlayerView } from './quest';
import type { AuctionHostView, AuctionPlayerView } from './auction';
import type { TalkHostView, TalkPlayerView } from './talk';

export type HostView = QuestHostView | TalkHostView | AuctionHostView;
export type PlayerView = QuestPlayerView | TalkPlayerView | AuctionPlayerView;

export type ServerMessage =
  | { type: 'roomCreated'; roomId: string; hostKey: string }
  | { type: 'joined'; roomId: string; playerId: string }
  | { type: 'view'; view: HostView | PlayerView }
  | { type: 'error'; code: string };
