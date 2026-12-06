// Answer box for phones: type, or tap 🎤 to speak (where the browser supports it).
import { useState } from 'react';
import { Lightbulb, Mic, Send } from 'lucide-react';
import { pack, t } from '../i18n';
import { useSpeech } from '../speech';

export function AnswerBox({
  lang,
  placeholder,
  sendLabel,
  ideas = [],
  onSend,
}: {
  lang: string;
  placeholder: string;
  sendLabel: string;
  ideas?: string[];
  onSend: (text: string, via: 'voice' | 'text') => void;
}) {
  const [text, setText] = useState('');
  const [spoken, setSpoken] = useState(false);
  // A spoken answer is sent as soon as the person stops speaking: nobody should have to tap Send
  // after talking, and the turn timer would otherwise run out with the words still in the box.
  const speech = useSpeech(pack(lang).speechCode, (heard) => {
    const full = (text.trim() ? `${text.trim()} ${heard}` : heard).slice(0, 600);
    onSend(full, 'voice');
    setText('');
    setSpoken(false);
  });
  const submit = () => {
    if (!text.trim()) return;
    onSend(text.trim(), spoken ? 'voice' : 'text');
    setText('');
    setSpoken(false);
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
        {speech.supported && (
          <button
            className={`btn btn-lg btn-square ${speech.listening ? 'btn-error animate-pulse' : ''}`}
            onClick={speech.listening ? speech.stop : speech.start}
            aria-label={t(lang, 'speak')}
          >
            <Mic className="size-6" aria-hidden />
          </button>
        )}
        <button className="btn btn-primary btn-lg flex-1" onClick={submit} disabled={!text.trim() || speech.listening}>
          {sendLabel} <Send className="size-5" aria-hidden />
        </button>
      </div>
      {speech.listening && <div className="text-sm text-center opacity-70">{t(lang, 'listening')}</div>}
    </div>
  );
}
