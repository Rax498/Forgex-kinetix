// Hey Koala voice on the laptop: the host's ears and voice for the whole room.
// SDK rules (README): one HeyKoalaCall per component, events in useEffect, end() on unmount.
import { useEffect, useState } from 'react';
import { HeyKoalaCall, type CallStatus, type TranscriptSegment } from '@heykoalaai/client';
import { t } from '../i18n';

export function VoicePanel({
  lang,
  roomId,
  hostKey,
  onActive,
}: {
  lang: string;
  roomId: string;
  hostKey: string;
  /** Tells the host screen voice is on, so it stops the browser's read-aloud. */
  onActive: (active: boolean) => void;
}) {
  const [call] = useState(() => new HeyKoalaCall());
  const [status, setStatus] = useState<CallStatus>(call.status);
  const [muted, setMuted] = useState(call.isMuted);
  const [heard, setHeard] = useState<TranscriptSegment | null>(null);
  const [said, setSaid] = useState<TranscriptSegment | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const offs = [
      call.on('status', setStatus),
      call.on('muted', setMuted),
      call.on('error', (e) => setError(e.code)),
      call.on('transcript', (seg) => (seg.speaker === 'user' ? setHeard(seg) : setSaid(seg))),
    ];
    return () => {
      offs.forEach((off) => off());
      void call.end();
    };
  }, [call]);

  const active = status !== 'idle' && status !== 'ended';
  useEffect(() => onActive(active), [active, onActive]);

  const start = () => {
    setError(null);
    setHeard(null);
    setSaid(null);
    call
      .start({
        getToken: async () => {
          const r = await fetch('/api/voice/start', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ roomId, hostKey }),
          });
          const body = await r.json();
          if (!r.ok) {
            setError(body.error ?? 'voice_start_failed');
            throw new Error(body.error);
          }
          return body.token as string;
        },
      })
      .catch(() => {}); // failures also arrive on the 'error' event
  };

  if (!active) {
    return (
      <div className="flex items-center gap-2">
        {error && <span className="text-error text-xs max-w-56">{t(lang, `error_${error}`)}</span>}
        <button className="btn btn-sm btn-primary" onClick={start}>
          {t(lang, 'voice_start')}
        </button>
      </div>
    );
  }

  const tone = { connecting: 'badge-ghost', listening: 'badge-success', thinking: 'badge-warning', speaking: 'badge-info' }[
    status as 'connecting' | 'listening' | 'thinking' | 'speaking'
  ];
  const caption = status === 'speaking' ? said?.text : heard?.text;
  return (
    <div className="flex items-center gap-2">
      <span className={`badge badge-soft ${tone}`}>
        {status === 'connecting' && <span className="loading loading-spinner loading-xs" />}
        {t(lang, `voice_status_${status}`)}
      </span>
      {caption && (
        <span className="text-xs text-base-content/70 max-w-72 truncate hidden md:inline" title={caption}>
          {caption}
        </span>
      )}
      <button className="btn btn-xs btn-ghost" onClick={() => call.toggleMute()}>
        {muted ? t(lang, 'voice_unmute') : t(lang, 'voice_mute')}
      </button>
      <button className="btn btn-xs btn-ghost" onClick={() => call.end()}>
        {t(lang, 'voice_stop')}
      </button>
    </div>
  );
}
