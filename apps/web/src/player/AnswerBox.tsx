// Answer box for phones: type, or tap Speak to dictate (where the browser supports it).
import { useState } from 'react';
import { pack, t } from '../i18n';
import { MicIcon, SendIcon, StopIcon } from '../icons';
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
  const speech = useSpeech(pack(lang).speechCode, (heard) => {
    setText((prev) => (prev ? `${prev} ${heard}` : heard));
    setSpoken(true);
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
        <div className="space-y-2">
          <div className="t-label">{t(lang, 'ideas')}</div>
          {ideas.map((idea) => (
            <button key={idea} className="btn btn-sm btn-block btn-ghost border border-base-300 justify-start h-auto py-2 text-left font-normal" onClick={() => setText(idea)}>
              {idea}
            </button>
          ))}
        </div>
      )}
      <textarea
        className="textarea w-full"
        value={speech.listening ? speech.text : text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        rows={3}
        maxLength={600}
        readOnly={speech.listening}
      />
      <div className="flex gap-2">
        {speech.supported && (
          <button className={`btn gap-2 ${speech.listening ? 'btn-error' : 'btn-outline'}`} onClick={speech.listening ? speech.stop : speech.start}>
            {speech.listening ? <StopIcon size={14} /> : <MicIcon size={16} />}
            {speech.listening ? t(lang, 'stop') : t(lang, 'speak')}
          </button>
        )}
        <button className="btn btn-primary flex-1 gap-2" onClick={submit} disabled={!text.trim() || speech.listening}>
          <SendIcon size={16} />
          {sendLabel}
        </button>
      </div>
      {speech.listening && <p className="text-sm text-center text-base-content/60">{t(lang, 'listening')}</p>}
    </div>
  );
}
