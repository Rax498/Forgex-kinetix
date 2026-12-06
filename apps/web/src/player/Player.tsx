// Phone: each person's own screen. Join -> the event's phone screen.
import { useState } from 'react';
import { Crown, Hand, Hourglass, LogIn, User } from 'lucide-react';
import type { PlayerView, ShowInfo } from '@app/shared';
import { useConnection } from '../connection';
import { t } from '../i18n';
import { Card, ErrorAlert, Label, ScoreBadge, useTheme } from '../ui';
import { AuctionPlayer } from './AuctionPlayer';
import { OpenPlayer } from './OpenPlayer';
import { QuestPlayer } from './QuestPlayer';
import { TalkPlayer } from './TalkPlayer';

const keyFor = (roomId: string) => `player-${roomId}`;

/** Custom event, before the start: the running order (no per-activity lobby, e.g. no hero picking). */
function ShowWaiting({ lang, show, preparing }: { lang: string; show: ShowInfo; preparing: boolean }) {
  return (
    <Card>
      <div className="card-body gap-3">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-primary/10 text-primary">
            <Hand className="size-7" aria-hidden />
          </span>
          <h2 className="font-display text-2xl font-bold text-primary">{show.title}</h2>
          <div className="text-sm opacity-70">{t(lang, 'show_hosted_by', { host: show.host })}</div>
        </div>
        <Label>{t(lang, 'show_running_order')}</Label>
        <ol className="space-y-1">
          {show.blocks.map((b, i) => (
            <li key={i} className="flex items-center gap-2 rounded-box bg-base-200 p-2 text-sm">
              <span className="grid size-6 place-items-center rounded-full bg-primary text-xs font-bold text-primary-content">{i + 1}</span>
              <span className="flex-1 font-medium">{b.title}</span>
              <span className="text-xs opacity-60">{t(lang, `activity_${b.activity}`)}</span>
            </li>
          ))}
        </ol>
        <p className="text-center opacity-70">
          <span className="loading loading-dots loading-sm mr-2 align-middle" />
          {t(lang, preparing ? 'preparing' : 'lobby_wait')}
        </p>
      </div>
    </Card>
  );
}

/** Custom event, at the end: this person's total and the top of the leaderboard. */
function ShowResult({ lang, show, me }: { lang: string; show: ShowInfo; me: string }) {
  const rank = show.leaderboard.findIndex((p) => p.id === me);
  return (
    <Card>
      <div className="card-body items-center gap-3 text-center">
        <Crown className="size-10 text-primary" aria-hidden />
        <h2 className="font-display text-2xl font-bold">{t(lang, 'show_finale')}</h2>
        <Label>{t(lang, 'show_your_total')}</Label>
        <div className="text-5xl font-bold text-primary">{show.leaderboard[rank]?.score ?? 0}</div>
        {rank >= 0 && <span className="badge badge-lg badge-primary badge-soft">{t(lang, 'show_rank', { n: rank + 1, total: show.leaderboard.length })}</span>}
        <ol className="w-full space-y-1 text-left">
          {show.leaderboard.slice(0, 5).map((p, i) => (
            <li key={p.id} className={`flex items-center gap-2 rounded-box p-2 ${p.id === me ? 'bg-primary/10 font-bold' : 'bg-base-200'}`}>
              <span className="w-5 text-center">{i + 1}</span>
              <span className="flex-1">{p.name}</span>
              <span>{p.score}</span>
            </li>
          ))}
        </ol>
      </div>
    </Card>
  );
}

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
  const show = view.show;
  const showBefore = !!show && (view.phase === 'preparing' || view.phase === 'lobby');
  const showDone = !!show && view.phase === 'ended' && !show.between;
  const nextBlock = show?.between ? show.blocks.find((b, i) => i > show.index && b.status === 'next') : undefined;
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
            <div className="text-xs opacity-60 leading-tight">{me?.roleName ?? show?.title ?? view.title}</div>
          </div>
        </div>
        <ScoreBadge score={show ? (show.leaderboard.find((p) => p.id === view.you.id)?.score ?? 0) : (me?.score ?? 0)} />
      </header>

      <div className="p-4 space-y-4">
        {nextBlock && (
          <div className="alert alert-info alert-soft">
            <Hourglass className="size-5" aria-hidden />
            <span>{t(lang, 'show_wait_next', { title: nextBlock.title })}</span>
          </div>
        )}
        {showBefore ? (
          <ShowWaiting lang={view.lang} show={show!} preparing={view.phase === 'preparing'} />
        ) : showDone ? (
          <ShowResult lang={view.lang} show={show!} me={view.you.id} />
        ) : view.kind === 'open' ? (
          <OpenPlayer
            view={view}
            onSend={(text, via) => send({ type: 'act', turnId: 'open', text, via })}
            onBuzz={(buzzId) => {
              setError(null);
              send({ type: 'buzz', buzzId });
            }}
            onVote={(pollId, option) => send({ type: 'vote', pollId, option })}
          />
        ) : view.kind === 'quest' ? (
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
          <TalkPlayer
            view={view}
            onAct={act}
            onBuzz={(buzzId) => {
              setError(null);
              send({ type: 'buzz', buzzId });
            }}
          />
        )}
        <ErrorAlert lang={lang} code={error} />
      </div>
    </main>
  );
}
