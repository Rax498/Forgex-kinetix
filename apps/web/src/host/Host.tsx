// Laptop: the shared screen and voice. Setup -> lobby -> the event's screen -> result or report.
import { useEffect, useRef, useState } from 'react';
import { Plus, Square, Volume2 } from 'lucide-react';
import type { HostView, ShowSpec } from '@app/shared';
import { useConnection } from '../connection';
import { pack, t } from '../i18n';
import { AiBadge, AppBar, ResultBanner, useTheme } from '../ui';
import { AuctionTable } from './AuctionTable';
import { OpenTable } from './OpenTable';
import { Lobby } from './Lobby';
import { QuestTable } from './QuestTable';
import { ShowBar, ShowFinale } from './ShowBar';
import { Setup } from './Setup';
import { TalkReport } from './TalkReport';
import { TalkTable } from './TalkTable';
import { VoicePanel } from './VoicePanel';

const KEY = 'host-session';
type Saved = { roomId: string; hostKey: string };
const loadSaved = (): Saved | null => JSON.parse(sessionStorage.getItem(KEY) ?? 'null');

/** Reads new lines aloud with the browser voice (until Hey Koala voice is wired in). */
function useReadAloud(view: HostView | null, enabled: boolean) {
  const lastId = useRef<number | null>(null);
  const room = useRef<string | null>(null);
  useEffect(() => {
    if (!view) return;
    const newest = view.log.at(-1)?.id ?? -1;
    if (lastId.current === null || room.current !== view.roomId) {
      lastId.current = newest; // first view, reload or new room: don't replay old lines
      room.current = view.roomId;
      return;
    }
    const fresh = view.log.filter((l) => l.id > lastId.current! && l.kind !== 'action');
    lastId.current = Math.max(lastId.current, newest);
    if (!enabled || !('speechSynthesis' in window)) return;
    for (const line of fresh) {
      const u = new SpeechSynthesisUtterance(line.text.replace(/"/g, ''));
      u.lang = pack(view.lang).speechCode;
      speechSynthesis.speak(u);
    }
  }, [view, enabled]);
}

export function Host() {
  const [readAloud, setReadAloud] = useState(true);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(loadSaved);
  const { view, error, setError, connected, send } = useConnection<HostView>({
    onOpen: (send) => {
      const s = loadSaved();
      if (s) send({ type: 'hostResume', ...s });
    },
    onMessage: (msg) => {
      if (msg.type === 'roomCreated') {
        const s = { roomId: msg.roomId, hostKey: msg.hostKey };
        sessionStorage.setItem(KEY, JSON.stringify(s));
        setSaved(s);
      }
      if (msg.type === 'error' && msg.code === 'room_not_found') {
        sessionStorage.removeItem(KEY); // server restarted: back to setup
        setSaved(null);
      }
    },
  });
  const current = saved && view?.roomId === saved.roomId ? view : null;
  useTheme(current?.theme);
  useReadAloud(current, readAloud && !voiceOn); // Hey Koala speaks when voice is on
  useEffect(() => {
    if (current) document.title = current.appName;
  }, [current?.appName]);

  const newSession = () => {
    sessionStorage.removeItem(KEY);
    setSaved(null);
    setError(null);
  };

  if (!saved) {
    return (
      <Setup
        lang="en"
        onCreate={(gameId, prompt) => {
          speechSynthesis?.cancel();
          send({ type: 'createRoom', gameId, prompt: prompt.trim() || undefined });
        }}
        onCreateShow={(spec) => {
          speechSynthesis?.cancel();
          send({ type: 'createRoom', show: spec as ShowSpec }); // toSpec fills every field
        }}
      />
    );
  }
  if (!current) {
    return (
      <main className="min-h-screen grid place-items-center">
        <span className="loading loading-spinner loading-lg text-primary" />
      </main>
    );
  }

  const { lang } = current;
  // With Hey Koala on, the agent listens; the browser Speak button is only the fallback.
  const speak = voiceOn
    ? undefined
    : (text: string) =>
        current.kind === 'open' ? send({ type: 'actFor', turnId: 'open', text }) : current.turn && send({ type: 'actFor', turnId: current.turn.turnId, text });
  const skip = () => send({ type: 'skip' });
  // A custom event shows a block's end screen between blocks; only the show's own end is the end.
  const show = current.show;
  const ended = current.phase === 'ended' && !show?.between;
  const showFinale = !!show && ended;
  const newGame = show?.between ? undefined : newSession;

  return (
    <main className="min-h-screen">
      <AppBar name={current.appName}>
        <span className="hidden max-w-60 truncate text-sm font-medium sm:inline">{current.title}</span>
        <span className="badge badge-neutral font-mono tracking-widest">{current.roomId}</span>
        <AiBadge view={current} />
        {!connected && <span className="badge badge-warning">{t(lang, 'connecting')}</span>}
        {/* Voice once the session runs, so the agent opens with the briefing or current situation. */}
        {!ended && current.phase !== 'lobby' && current.phase !== 'preparing' && <VoicePanel lang={lang} roomId={current.roomId} hostKey={saved.hostKey} onActive={setVoiceOn} />}
        <label className="label cursor-pointer gap-2 text-sm text-base-content">
          <Volume2 className="size-4" aria-hidden /> {t(lang, 'read_aloud')}
          <input type="checkbox" className="toggle toggle-primary toggle-sm" checked={readAloud} onChange={(e) => setReadAloud(e.target.checked)} />
        </label>
        {ended ? (
          <button className="btn btn-sm btn-primary" onClick={newSession}>
            <Plus className="size-4" aria-hidden /> {t(lang, 'new_game')}
          </button>
        ) : (
          <button className="btn btn-sm btn-error btn-outline" onClick={() => setConfirmEnd(true)}>
            <Square className="size-3.5" aria-hidden /> {t(lang, 'end_game')}
          </button>
        )}
      </AppBar>

      {show && show.clock && !showFinale && <ShowBar lang={lang} show={show} send={send} />}

      {showFinale ? (
        <ShowFinale lang={lang} show={show!} onNewGame={newSession} />
      ) : current.phase === 'preparing' || current.phase === 'lobby' ? (
        <Lobby view={current} error={error} onStart={() => send({ type: 'start' })} />
      ) : current.kind === 'open' ? (
        <OpenTable view={current} onSkip={skip} onSpeak={speak} onTool={(tool) => send({ type: 'hostTool', tool })} onNewGame={newGame} />
      ) : current.kind === 'auction' ? (
        <AuctionTable view={current} onSkip={skip} />
      ) : current.kind === 'talk' && current.phase === 'ended' ? (
        <TalkReport view={current} hostKey={saved.hostKey} onNewGame={newGame} />
      ) : current.phase === 'ended' ? (
        <section className="p-6 max-w-4xl mx-auto">
          <ResultBanner view={current} onNewGame={newGame} />
        </section>
      ) : current.kind === 'quest' ? (
        <QuestTable view={current} onSkip={skip} onSpeak={speak} />
      ) : (
        <TalkTable view={current} onSkip={skip} onSpeak={speak} />
      )}

      {confirmEnd && (
        <dialog className="modal modal-open" onClick={() => setConfirmEnd(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-lg">{t(lang, 'end_confirm')}</h3>
            <div className="modal-action">
              <button className="btn" onClick={() => setConfirmEnd(false)}>
                {t(lang, 'cancel')}
              </button>
              <button
                className="btn btn-error"
                onClick={() => {
                  send({ type: 'endGame' });
                  setConfirmEnd(false);
                }}
              >
                <Square className="size-4" aria-hidden /> {t(lang, 'end_game')}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </main>
  );
}
