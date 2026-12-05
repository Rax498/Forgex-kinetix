// Hey Koala voice on the laptop: the host's ears and voice for the whole room.
// SDK rules (README): one HeyKoalaCall per component, events in useEffect, end() on unmount.
import { useEffect, useState } from 'react';
import { Ear, Mic, MicOff, Volume2 } from 'lucide-react';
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
        <button className="btn btn-sm" onClick={start}>
          <Mic className="size-4" aria-hidden /> {t(lang, 'voice_start')}
        </button>
        {error && <span className="text-error text-xs max-w-56">{t(lang, `error_${error}`)}</span>}
      </div>
    );
  }

  const tone = { connecting: 'badge-ghost', listening: 'badge-success', thinking: 'badge-warning', speaking: 'badge-info' }[
    status as 'connecting' | 'listening' | 'thinking' | 'speaking'
  ];
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className={`badge gap-1 ${tone} ${status === 'listening' ? 'animate-pulse' : ''}`}>
        {status === 'connecting' ? <span className="loading loading-dots loading-xs" /> : <Mic className="size-3.5" aria-hidden />}
        {t(lang, `voice_status_${status}`)}
      </span>
      {(heard || said) && (
        <span className="flex max-w-80 items-center gap-1 text-xs opacity-80" title={`${heard?.text ?? ''} / ${said?.text ?? ''}`}>
          {status === 'speaking' ? <Volume2 className="size-3.5 shrink-0" aria-hidden /> : <Ear className="size-3.5 shrink-0" aria-hidden />}
          <span className="truncate">{status === 'speaking' ? (said?.text ?? '') : (heard?.text ?? '')}</span>
        </span>
      )}
      <button className="btn btn-xs" onClick={() => call.toggleMute()}>
        {muted ? <MicOff className="size-3.5" aria-hidden /> : <Mic className="size-3.5" aria-hidden />}
        {t(lang, muted ? 'voice_unmute' : 'voice_mute')}
      </button>
      <button className="btn btn-xs btn-error btn-outline" onClick={() => call.end()}>
        {t(lang, 'voice_stop')}
      </button>
    </div>
  );
}
