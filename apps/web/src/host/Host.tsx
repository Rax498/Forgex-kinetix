// Laptop: the shared screen and voice. Setup -> lobby -> the event's screen -> result or report.
import { useEffect, useRef, useState } from 'react';
import type { HostView } from '@app/shared';
import { useConnection } from '../connection';
import { pack, t } from '../i18n';
import { AiBadge, ResultCard, useTheme } from '../ui';
import { Lobby } from './Lobby';
import { QuestTable } from './QuestTable';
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
      />
    );
  }
  if (!current) {
    return (
      <main className="min-h-screen grid place-items-center">
        <span className="loading loading-spinner loading-md" />
      </main>
    );
  }

  const { lang } = current;
  // With Hey Koala on, the agent listens; the browser Speak button is only the fallback.
  const speak = voiceOn ? undefined : (text: string) => current.turn && send({ type: 'actFor', turnId: current.turn.turnId, text });
  const skip = () => send({ type: 'skip' });
  const ended = current.phase === 'ended';

  return (
    <main className="min-h-screen">
      <header className="navbar bg-base-100 border-b border-base-300 px-4 gap-3 flex-wrap">
        <div className="flex-1 flex items-center gap-3 flex-wrap min-w-0">
          <span className="font-semibold">{current.appName}</span>
          <span className="text-base-content/40 hidden sm:inline">/</span>
          <span className="text-base-content/80 hidden sm:inline truncate">{current.title}</span>
          <span className="badge badge-ghost font-mono">{current.roomId}</span>
          <AiBadge view={current} />
          {!connected && <span className="badge badge-warning badge-soft">{t(lang, 'connecting')}</span>}
        </div>
        {/* Voice once the session runs, so the agent opens with the briefing or current situation. */}
        {!ended && current.phase !== 'lobby' && current.phase !== 'preparing' && (
          <VoicePanel lang={lang} roomId={current.roomId} hostKey={saved.hostKey} onActive={setVoiceOn} />
        )}
        {!voiceOn && (
          <label className="label cursor-pointer gap-2 text-sm">
            {t(lang, 'read_aloud')}
            <input type="checkbox" className="toggle toggle-sm" checked={readAloud} onChange={(e) => setReadAloud(e.target.checked)} />
          </label>
        )}
        {ended ? (
          <button className="btn btn-sm btn-primary" onClick={newSession}>
            {t(lang, 'new_game')}
          </button>
        ) : (
          <button className="btn btn-sm btn-ghost text-error" onClick={() => setConfirmEnd(true)}>
            {t(lang, 'end_game')}
          </button>
        )}
      </header>

      {current.phase === 'preparing' || current.phase === 'lobby' ? (
        <Lobby view={current} error={error} onStart={() => send({ type: 'start' })} />
      ) : current.kind === 'talk' && ended ? (
        <TalkReport view={current} hostKey={saved.hostKey} onNewGame={newSession} />
      ) : ended ? (
        <section className="p-6 max-w-4xl mx-auto">
          <ResultCard view={current} onNewGame={newSession} />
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
                {t(lang, 'end_game')}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </main>
  );
}
