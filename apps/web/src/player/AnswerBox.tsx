// Answer box for phones: type, or tap the microphone to speak.
// - A spoken answer is sent as soon as the person stops speaking (nobody has to tap Send after talking).
// - When the turn's time runs out (deadlineMs), whatever is in the box, or being said, is sent at once, so
//   nothing said during the turn is lost (the server still accepts it for a few seconds).
// - The microphone is always shown; if this browser can't do voice typing, tapping it says why.
import { useEffect, useRef, useState } from 'react';
import { Lightbulb, Mic, MicOff, Send } from 'lucide-react';
import { pack, t } from '../i18n';
import { useSpeech } from '../speech';

export function AnswerBox({
  lang,
  placeholder,
  sendLabel,
  ideas = [],
  onSend,
  deadlineMs,
  deadlineKey,
}: {
  lang: string;
  placeholder: string;
  sendLabel: string;
  ideas?: string[];
  onSend: (text: string, via: 'voice' | 'text') => void;
  /** Ms until the turn's clock shows 0 (undefined: no time limit). */
  deadlineMs?: number;
  /** The turn this deadline belongs to (a new turn gets a new deadline). */
  deadlineKey?: string;
}) {
  const [text, setText] = useState('');
  const [spoken, setSpoken] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const textRef = useRef(text);
  textRef.current = text;

  const speech = useSpeech(pack(lang).speechCode, (heard) => {
    const typed = textRef.current.trim();
    const full = (typed ? `${typed} ${heard}` : heard).slice(0, 600);
    onSend(full, 'voice');
    setText('');
    setSpoken(false);
  });
  const listeningRef = useRef(speech.listening);
  listeningRef.current = speech.listening;

  const submit = () => {
    if (!text.trim()) return;
    onSend(text.trim(), spoken ? 'voice' : 'text');
    setText('');
    setSpoken(false);
  };

  // Time is up: send what was said (stopping the microphone sends it) or typed.
  const sendNow = useRef(() => {});
  sendNow.current = () => {
    if (listeningRef.current) speech.stop();
    else if (textRef.current.trim()) {
      onSend(textRef.current.trim(), spoken ? 'voice' : 'text');
      setText('');
      setSpoken(false);
    }
  };
  useEffect(() => {
    if (deadlineMs == null) return;
    const id = setTimeout(() => sendNow.current(), Math.max(0, deadlineMs - 300));
    return () => clearTimeout(id);
    // a new deadline only when the turn changes or the clock is moved (host still speaking)
  }, [deadlineKey, deadlineMs]);

  const mic = () => {
    if (speech.listening) return speech.stop();
    if (!speech.supported) return setHint(t(lang, window.isSecureContext ? 'voice_not_supported' : 'voice_needs_https'));
    setHint(null);
    speech.start();
  };

  return (
    <div className="space-y-3">
      {ideas.length > 0 && (
        <>
          <div className="text-xs font-medium uppercase tracking-wide text-base-content/60">{t(lang, 'ideas')}</div>
          {ideas.map((idea) => (
            <button key={idea} className="btn btn-outline btn-secondary btn-sm btn-block justify-start h-auto py-2 text-left normal-case" onClick={() => setText(idea)}>
              <Lightbulb className="size-4 shrink-0" aria-hidden /> {idea}
            </button>
          ))}
        </>
      )}
      <textarea
        className="textarea w-full text-base"
        value={speech.listening ? speech.text : text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        rows={3}
        maxLength={600}
        readOnly={speech.listening}
      />
      <div className="flex gap-2">
        <button
          className={`btn btn-lg btn-square ${speech.listening ? 'btn-error animate-pulse' : speech.supported ? 'btn-secondary' : 'btn-ghost border-base-300'}`}
          onClick={mic}
          aria-label={t(lang, 'speak')}
        >
          {speech.supported ? <Mic className="size-6" aria-hidden /> : <MicOff className="size-6 opacity-60" aria-hidden />}
        </button>
        <button className="btn btn-primary btn-lg flex-1" onClick={submit} disabled={!text.trim() || speech.listening}>
          {sendLabel} <Send className="size-5" aria-hidden />
        </button>
      </div>
      {speech.listening && <div className="text-sm text-center opacity-70">{t(lang, 'listening')}</div>}
      {(hint || speech.error) && <div className="alert alert-warning alert-soft text-sm">{hint ?? t(lang, `voice_err_${speech.error}`)}</div>}
    </div>
  );
}
