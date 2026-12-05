// Phone: each person's own screen. Join -> the event's phone screen.
import { useState } from 'react';
import { LogIn, User } from 'lucide-react';
import type { PlayerView } from '@app/shared';
import { useConnection } from '../connection';
import { t } from '../i18n';
import { ErrorAlert, Label, ScoreBadge, useTheme } from '../ui';
import { AuctionPlayer } from './AuctionPlayer';
import { QuestPlayer } from './QuestPlayer';
import { TalkPlayer } from './TalkPlayer';

const keyFor = (roomId: string) => `player-${roomId}`;

function JoinForm({ roomId, lang, onJoin }: { roomId: string; lang?: string; onJoin: (name: string) => void }) {
  const [name, setName] = useState('');
  return (
    <form
      className="card border border-base-300 bg-base-100 shadow-sm"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onJoin(name.trim());
      }}
    >
      <div className="card-body gap-4">
        <div className="text-center">
          <Label>{t(lang, 'room_code')}</Label>
          <div className="font-mono text-4xl font-bold tracking-[0.3em] text-primary">{roomId}</div>
        </div>
        <input
          className="input input-lg w-full text-center"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t(lang, 'name_placeholder')}
          maxLength={20}
          autoFocus
        />
        <button className="btn btn-primary btn-lg btn-block" disabled={!name.trim()}>
          <LogIn className="size-5" aria-hidden /> {t(lang, 'join')}
        </button>
      </div>
    </form>
  );
}

export function Player({ roomId }: { roomId: string }) {
  const [needsJoin, setNeedsJoin] = useState(!localStorage.getItem(keyFor(roomId)));
  const { view, error, setError, send } = useConnection<PlayerView>({
    onOpen: (send) => {
      const playerId = localStorage.getItem(keyFor(roomId));
      if (playerId) send({ type: 'resume', roomId, playerId });
    },
    onMessage: (msg) => {
      if (msg.type === 'joined') {
        localStorage.setItem(keyFor(roomId), msg.playerId);
        setNeedsJoin(false);
      }
      if (msg.type === 'error' && (msg.code === 'player_not_found' || msg.code === 'room_not_found')) {
        localStorage.removeItem(keyFor(roomId));
        setNeedsJoin(true);
      }
    },
  });
  useTheme(view?.theme);
  const lang = view?.lang;

  if (needsJoin || !view) {
    return (
      <main className="min-h-screen grid place-items-center p-4">
        <div className="w-full max-w-sm space-y-4">
          {needsJoin ? (
            <JoinForm roomId={roomId} lang={lang} onJoin={(name) => send({ type: 'join', roomId, name })} />
          ) : (
            <div className="text-center">
              <span className="loading loading-spinner loading-lg text-primary" />
            </div>
          )}
          <ErrorAlert lang={lang} code={error} />
        </div>
      </main>
    );
  }

  const me = view.players.find((p) => p.id === view.you.id);
  const act = (text: string, via: 'voice' | 'text') => view.turn && send({ type: 'act', turnId: view.turn.turnId, text, via });

  return (
    <main className="min-h-screen max-w-md mx-auto pb-8">
      <header className="navbar sticky top-0 z-10 border-b border-base-300 bg-base-100/90 px-3 backdrop-blur">
        <div className="flex-1 gap-2 flex items-center">
          <span className="grid size-9 place-items-center rounded-full bg-neutral text-neutral-content">
            {me?.icon ?? <User className="size-5" aria-hidden />}
          </span>
          <div>
            <div className="font-bold leading-tight">{view.you.name}</div>
            <div className="text-xs opacity-60 leading-tight">{me?.roleName ?? view.title}</div>
          </div>
        </div>
        <ScoreBadge score={me?.score ?? 0} />
      </header>

      <div className="p-4 space-y-4">
        {view.kind === 'quest' ? (
          <QuestPlayer
            view={view}
            onPick={(hero) => {
              setError(null);
              send({ type: 'pickHero', hero });
            }}
            onAct={act}
          />
        ) : view.kind === 'auction' ? (
          <AuctionPlayer
            view={view}
            onBid={(lotId, amount) => {
              setError(null);
              send({ type: 'bid', lotId, amount });
            }}
            onSay={(lotId, text) => send({ type: 'act', turnId: lotId, text, via: 'voice' })}
          />
        ) : (
          <TalkPlayer view={view} onAct={act} />
        )}
        <ErrorAlert lang={lang} code={error} />
      </div>
    </main>
  );
}
