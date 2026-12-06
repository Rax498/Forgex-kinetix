// Hey Koala voice on the laptop: the host's ears and voice for the whole room.
// SDK rules (README): one HeyKoalaCall per component, events in useEffect, end() on unmount.
import { useEffect, useState } from 'react';
import { HeyKoalaCall, type CallStatus, type TranscriptSegment } from '@heykoalaai/client';
import { t } from '../i18n';
import { MicIcon, MicOffIcon, PhoneOffIcon } from '../icons';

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
        <button className="btn btn-sm btn-primary gap-2" onClick={start}>
          <MicIcon size={16} />
          {t(lang, 'voice_start')}
        </button>
      </div>
    );
  }

  const tone = { connecting: 'text-base-content/60', listening: 'text-success', thinking: 'text-warning', speaking: 'text-info' }[
    status as 'connecting' | 'listening' | 'thinking' | 'speaking'
  ];
  const caption = status === 'speaking' ? said?.text : heard?.text;
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-2 rounded-field border border-base-300 bg-base-100 px-3 h-8">
        <span className={`live-dot ${tone}`} />
        <span className="text-sm font-medium">{t(lang, `voice_status_${status}`)}</span>
        {caption && (
          <span className="text-xs t-muted max-w-64 truncate hidden lg:inline border-l border-base-300 pl-2" title={caption}>
            {caption}
          </span>
        )}
      </div>
      <button
        className={`btn btn-sm btn-square ${muted ? 'btn-warning' : 'btn-ghost border border-base-300'}`}
        onClick={() => call.toggleMute()}
        title={muted ? t(lang, 'voice_unmute') : t(lang, 'voice_mute')}
        aria-label={muted ? t(lang, 'voice_unmute') : t(lang, 'voice_mute')}
      >
        {muted ? <MicOffIcon size={16} /> : <MicIcon size={16} />}
      </button>
      <button className="btn btn-sm btn-error gap-2" onClick={() => call.end()}>
        <PhoneOffIcon size={16} />
        {t(lang, 'voice_end')}
      </button>
    </div>
  );
}
