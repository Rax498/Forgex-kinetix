// Laptop: the shared screen and voice.
import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import type { HostView } from '@app/shared';
import { useConnection, useCountdown } from '../connection';
import { pack, t } from '../i18n';
import { Countdown, ErrorAlert, ResultBanner, RollCard, SceneCard, StoryLog, TideMeter, useTheme } from '../ui';

const KEY = 'host-session';

/** Reads new narration aloud with the browser voice (until Hey Koala voice is wired in). */
function useReadAloud(view: HostView | null, enabled: boolean) {
  const lastId = useRef<number | null>(null);
  useEffect(() => {
    if (!view) return;
    const newest = view.log.at(-1)?.id ?? -1;
    if (lastId.current === null) {
      lastId.current = newest; // first view or reload: don't replay old lines
      return;
    }
    const fresh = view.log.filter((l) => l.id > lastId.current! && l.kind !== 'system');
    lastId.current = Math.max(lastId.current, newest);
    if (!enabled || !('speechSynthesis' in window)) return;
    for (const line of fresh) {
      const u = new SpeechSynthesisUtterance(line.text.replace(/"/g, ''));
      u.lang = pack(view.lang).speechCode;
      speechSynthesis.speak(u);
    }
  }, [view, enabled]);
}

function Lobby({ view, error, onStart }: { view: HostView; error: string | null; onStart: () => void }) {
  const [qr, setQr] = useState('');
  useEffect(() => {
    QRCode.toDataURL(view.joinUrl, { margin: 1, width: 320 }).then(setQr);
  }, [view.joinUrl]);
  const { lang } = view;
  const ready = view.players.length > 0 && view.players.every((p) => p.hero);

  return (
    <section className="grid lg:grid-cols-[auto_1fr] gap-8 p-6 md:p-10 max-w-6xl mx-auto">
      <div className="card bg-base-200/80 shadow-2xl border border-base-300">
        <div className="card-body items-center text-center">
          <h2 className="card-title font-display">{t(lang, 'lobby_scan')}</h2>
          {qr && <img src={qr} alt="QR code" className="rounded-box bg-white p-2 w-64" />}
          <div className="text-xs uppercase tracking-widest opacity-60 mt-2">{t(lang, 'room_code')}</div>
          <div className="font-display text-5xl font-bold tracking-[0.3em] text-primary">{view.roomId}</div>
          <code className="text-xs opacity-50 break-all">{view.joinUrl}</code>
        </div>
      </div>

      <div className="card bg-base-200/80 shadow-2xl border border-base-300">
        <div className="card-body">
          <h1 className="font-display text-4xl font-bold text-primary">{view.worldTitle}</h1>
          <p className="opacity-80 text-lg">{view.intro}</p>
          <div className="divider">
            {t(lang, 'lobby_players')} <span className="badge badge-primary">{view.players.length}</span>
          </div>
          {view.players.length === 0 && (
            <p className="text-center opacity-60">
              <span className="loading loading-dots loading-md mr-2 align-middle" />
              {t(lang, 'lobby_none')}
            </p>
          )}
          <div className="grid sm:grid-cols-2 gap-3">
            {view.players.map((p) => (
              <div key={p.id} className="flex items-center gap-3 bg-base-300/60 rounded-box p-3 animate-rise">
                <div className="avatar avatar-placeholder">
                  <div className="bg-neutral text-neutral-content w-12 rounded-full text-2xl">
                    <span>{p.heroIcon ?? '❔'}</span>
                  </div>
                </div>
                <div>
                  <div className="font-bold text-lg">{p.name}</div>
                  {p.heroName ? (
                    <span className="badge badge-accent badge-sm">{p.heroName}</span>
                  ) : (
                    <span className="badge badge-ghost badge-sm">{t(lang, 'choosing')}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
          <ErrorAlert lang={lang} code={error} />
          <div className="card-actions justify-end mt-4">
            {!ready && view.players.length > 0 && <span className="self-center text-sm opacity-60">{t(lang, 'lobby_need_heroes')}</span>}
            <button className="btn btn-primary btn-lg" disabled={!ready} onClick={onStart}>
              ⚔️ {t(lang, 'lobby_start')}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Table({ view, onSkip, onNewGame }: { view: HostView; onSkip: () => void; onNewGame: () => void }) {
  const { lang, turn } = view;
  const seconds = useCountdown(turn?.msLeft);
  const turnPlayer = view.players.find((p) => p.id === turn?.playerId);

  return (
    <section className="grid lg:grid-cols-[1fr_360px] gap-6 p-4 md:p-6 max-w-7xl mx-auto">
      <div className="space-y-6">
        {view.phase === 'ended' && <ResultBanner view={view} onNewGame={onNewGame} />}
        <SceneCard view={view} />
        <div className="card bg-base-200/80 shadow-xl border border-base-300">
          <div className="card-body">
            <h3 className="text-xs uppercase tracking-widest opacity-60">📜 {t(lang, 'story')}</h3>
            <StoryLog lines={view.log} />
          </div>
        </div>
      </div>

      <aside className="space-y-4">
        {turn && turnPlayer && (
          <div className="card bg-base-200/80 shadow-xl border-2 border-primary">
            <div className="card-body flex-row items-center gap-4 p-4">
              <div className="avatar avatar-placeholder">
                <div className="bg-primary text-primary-content w-14 rounded-full text-3xl">
                  <span>{turnPlayer.heroIcon}</span>
                </div>
              </div>
              <div className="flex-1">
                <div className="font-display font-bold text-xl">{t(lang, 'turn_of', { name: turnPlayer.name })}</div>
                {view.phase === 'resolving' ? (
                  <div className="text-sm opacity-70">
                    <span className="loading loading-dots loading-sm mr-1 align-middle" />
                    {t(lang, 'resolving')}
                  </div>
                ) : (
                  <button className="btn btn-ghost btn-xs mt-1" onClick={onSkip}>
                    ⏭ {t(lang, 'skip')}
                  </button>
                )}
              </div>
              {view.phase === 'acting' && <Countdown seconds={seconds} totalMs={turn.msTotal} />}
            </div>
          </div>
        )}

        <RollCard view={view} />

        <div className="card bg-base-200/80 shadow-xl border border-base-300">
          <div className="card-body p-4 gap-4">
            <TideMeter view={view} />
            <div className="divider my-0 text-xs">{t(lang, 'party')}</div>
            <ul className="space-y-2">
              {view.players.map((p) => (
                <li key={p.id} className={`flex items-center gap-3 rounded-box p-2 ${p.id === turn?.playerId ? 'bg-primary/15' : ''}`}>
                  <span className="text-2xl">{p.heroIcon}</span>
                  <div className="flex-1">
                    <div className="font-bold">
                      {p.name} {!p.connected && <span className="badge badge-warning badge-xs">{t(lang, 'offline')}</span>}
                    </div>
                    <div className="text-xs opacity-60">
                      {p.heroName}
                      {p.items.length > 0 && ` · 🎒 ${p.items.join(', ')}`}
                    </div>
                  </div>
                  <span className="badge badge-primary badge-outline">⭐ {p.score}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </aside>
    </section>
  );
}

export function Host() {
  const [readAloud, setReadAloud] = useState(true);
  const { view, error, connected, send } = useConnection<HostView>({
    onOpen: (send) => {
      const saved = sessionStorage.getItem(KEY);
      send(saved ? { type: 'hostResume', ...JSON.parse(saved) } : { type: 'createRoom' });
    },
    onMessage: (msg, send) => {
      if (msg.type === 'roomCreated') sessionStorage.setItem(KEY, JSON.stringify({ roomId: msg.roomId, hostKey: msg.hostKey }));
      if (msg.type === 'error' && msg.code === 'room_not_found') {
        sessionStorage.removeItem(KEY); // server restarted: open a fresh room
        send({ type: 'createRoom' });
      }
    },
  });
  useTheme(view?.theme);
  useReadAloud(view, readAloud);
  useEffect(() => {
    if (view) document.title = view.appName;
  }, [view?.appName]);

  if (!view) {
    return (
      <main className="min-h-screen grid place-items-center">
        <span className="loading loading-ring loading-lg text-primary" />
      </main>
    );
  }
  const { lang } = view;

  return (
    <main className="min-h-screen">
      <header className="navbar bg-base-200/70 backdrop-blur border-b border-base-300 px-4">
        <div className="flex-1 gap-3">
          <span className="font-display text-xl font-bold text-primary">{view.appName}</span>
          <span className="badge badge-neutral hidden sm:inline-flex">{view.worldTitle}</span>
          <span className="badge badge-outline font-mono">{view.roomId}</span>
          {!connected && <span className="badge badge-warning">{t(lang, 'connecting')}</span>}
        </div>
        <label className="label cursor-pointer gap-2">
          <span className="text-sm">🔊 {t(lang, 'read_aloud')}</span>
          <input type="checkbox" className="toggle toggle-primary toggle-sm" checked={readAloud} onChange={(e) => setReadAloud(e.target.checked)} />
        </label>
      </header>

      {view.phase === 'lobby' ? (
        <Lobby view={view} error={error} onStart={() => send({ type: 'start' })} />
      ) : (
        <Table
          view={view}
          onSkip={() => send({ type: 'skip' })}
          onNewGame={() => {
            sessionStorage.removeItem(KEY);
            send({ type: 'createRoom' });
          }}
        />
      )}
    </main>
  );
}
