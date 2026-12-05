// Phone: each player's own screen.
import { useState } from 'react';
import type { PlayerView } from '@app/shared';
import { useConnection, useCountdown } from '../connection';
import { t } from '../i18n';
import { Countdown, ErrorAlert, ResultBanner, RollCard, SceneCard, TideMeter, useTheme } from '../ui';

const keyFor = (roomId: string) => `player-${roomId}`;

function JoinForm({ roomId, lang, onJoin }: { roomId: string; lang?: string; onJoin: (name: string) => void }) {
  const [name, setName] = useState('');
  return (
    <form
      className="card bg-base-200/80 shadow-2xl border border-base-300"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onJoin(name.trim());
      }}
    >
      <div className="card-body gap-4">
        <div className="text-center">
          <div className="text-xs uppercase tracking-widest opacity-60">{t(lang, 'room_code')}</div>
          <div className="font-display text-4xl font-bold tracking-[0.3em] text-primary">{roomId}</div>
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
          {t(lang, 'join')}
        </button>
      </div>
    </form>
  );
}

function HeroPicker({ view, onPick }: { view: PlayerView; onPick: (hero: PlayerView['heroes'][number]['id']) => void }) {
  const { lang } = view;
  return (
    <section className="space-y-3">
      <h2 className="font-display text-2xl font-bold text-center text-primary">{t(lang, 'pick_hero')}</h2>
      <div className="grid grid-cols-2 gap-3">
        {view.heroes.map((h) => {
          const mine = view.you.hero === h.id;
          const taken = !!h.takenBy && !mine;
          return (
            <button
              key={h.id}
              disabled={taken}
              onClick={() => onPick(h.id)}
              className={`card text-left transition border-2 ${
                mine ? 'border-primary bg-primary/15 shadow-lg scale-[1.02]' : 'border-base-300 bg-base-200/80'
              } ${taken ? 'opacity-40' : 'active:scale-95'}`}
            >
              <div className="card-body p-3 gap-1">
                <div className="text-4xl">{h.icon}</div>
                <div className="font-display font-bold">{h.name}</div>
                <div className="text-xs opacity-70">{taken ? t(lang, 'taken_by', { name: h.takenBy! }) : h.description}</div>
              </div>
            </button>
          );
        })}
      </div>
      {view.you.hero && (
        <p className="text-center opacity-70">
          <span className="loading loading-dots loading-sm mr-2 align-middle" />
          {t(lang, 'lobby_wait')}
        </p>
      )}
    </section>
  );
}

function YourTurn({ view, onAct }: { view: PlayerView; onAct: (text: string) => void }) {
  const [text, setText] = useState('');
  const seconds = useCountdown(view.turn?.msLeft);
  const { lang } = view;
  const submit = () => {
    if (!text.trim()) return;
    onAct(text.trim());
    setText('');
  };
  return (
    <div className="card bg-base-200/90 border-2 border-primary shadow-2xl animate-rise">
      <div className="card-body p-4 gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-primary">✨ {t(lang, 'your_turn')}</h2>
          <Countdown seconds={seconds} totalMs={view.turn?.msTotal ?? 1} />
        </div>
        <div className="text-xs uppercase tracking-widest opacity-60">{t(lang, 'ideas')}</div>
        {view.ideas.map((idea) => (
          <button key={idea} className="btn btn-outline btn-secondary btn-sm justify-start h-auto py-2 text-left normal-case" onClick={() => setText(idea)}>
            💡 {idea}
          </button>
        ))}
        <textarea
          className="textarea w-full text-base"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t(lang, 'action_placeholder')}
          rows={3}
          maxLength={300}
        />
        <button className="btn btn-primary btn-lg btn-block" onClick={submit} disabled={!text.trim()}>
          🎲 {t(lang, 'send')}
        </button>
      </div>
    </div>
  );
}

function Waiting({ view }: { view: PlayerView }) {
  const { lang } = view;
  const label = view.phase === 'resolving' ? t(lang, 'resolving') : view.turn ? t(lang, 'turn_of', { name: view.turn.playerName }) : '';
  const lastNarration = view.log.filter((l) => l.kind === 'narration').at(-1)?.text;
  return (
    <div className="space-y-3">
      <div className="alert alert-soft">
        <span className="loading loading-dots loading-sm" />
        <span className="font-bold">{label}</span>
      </div>
      {lastNarration && (
        <div className="card bg-base-200/80 border border-base-300">
          <div className="card-body p-4 italic leading-relaxed animate-rise">📜 {lastNarration}</div>
        </div>
      )}
    </div>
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
              <span className="loading loading-ring loading-lg text-primary" />
            </div>
          )}
          <ErrorAlert lang={lang} code={error} />
        </div>
      </main>
    );
  }

  const me = view.players.find((p) => p.id === view.you.id);

  return (
    <main className="min-h-screen max-w-md mx-auto pb-8">
      <header className="navbar bg-base-200/70 backdrop-blur border-b border-base-300 px-3 sticky top-0 z-10">
        <div className="flex-1 gap-2">
          <span className="text-2xl">{me?.heroIcon ?? '❔'}</span>
          <div>
            <div className="font-bold leading-tight">{view.you.name}</div>
            {me?.heroName && <div className="text-xs opacity-60 leading-tight">{me.heroName}</div>}
          </div>
        </div>
        <span className="badge badge-primary">⭐ {me?.score ?? 0}</span>
      </header>

      <div className="p-4 space-y-4">
        {view.phase === 'lobby' ? (
          <HeroPicker
            view={view}
            onPick={(hero) => {
              setError(null);
              send({ type: 'pickHero', hero });
            }}
          />
        ) : (
          <>
            {view.phase === 'ended' && <ResultBanner view={view} />}
            <SceneCard view={view} compact />
            {view.yourTurn ? (
              <YourTurn view={view} onAct={(text) => view.turn && send({ type: 'act', turnId: view.turn.turnId, text, via: 'text' })} />
            ) : (
              view.phase !== 'ended' && <Waiting view={view} />
            )}
            <RollCard view={view} compact />
            <TideMeter view={view} />
            {me && me.items.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {me.items.map((i) => (
                  <span key={i} className="badge badge-accent">
                    🎒 {i}
                  </span>
                ))}
              </div>
            )}
          </>
        )}
        <ErrorAlert lang={lang} code={error} />
      </div>
    </main>
  );
}
