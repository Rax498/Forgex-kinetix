// Shared contract between server and web.
export * from './common';
export * from './quest';
export * from './talk';
export * from './auction';
export * from './show';
export * from './open';

import type { QuestHostView, QuestPlayerView } from './quest';
import type { AuctionHostView, AuctionPlayerView } from './auction';
import type { TalkHostView, TalkPlayerView } from './talk';
import type { OpenHostView, OpenPlayerView } from './open';

export type HostView = QuestHostView | TalkHostView | AuctionHostView | OpenHostView;
export type PlayerView = QuestPlayerView | TalkPlayerView | AuctionPlayerView | OpenPlayerView;

export type ServerMessage =
  | { type: 'roomCreated'; roomId: string; hostKey: string }
  | { type: 'joined'; roomId: string; playerId: string }
  | { type: 'view'; view: HostView | PlayerView }
  | { type: 'error'; code: string };
