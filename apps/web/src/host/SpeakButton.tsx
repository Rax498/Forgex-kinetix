// Laptop Speak button: hold to talk, release to send the answer for whoever's turn it is.
import { pack, t } from '../i18n';
import { Mic } from 'lucide-react';
import { useSpeech } from '../speech';

export function SpeakButton({ lang, playerName, onText }: { lang: string; playerName: string; onText: (text: string) => void }) {
  const speech = useSpeech(pack(lang).speechCode, onText);
  if (!speech.supported) return null;
  return (
    <div className="space-y-2">
      <button
        className={`btn btn-block btn-lg ${speech.listening ? 'btn-error animate-pulse' : 'btn-secondary'}`}
        onPointerDown={speech.start}
        onPointerUp={speech.stop}
        onPointerLeave={() => speech.listening && speech.stop()}
      >
        <Mic className="size-5" aria-hidden /> {speech.listening ? t(lang, 'listening') : t(lang, 'speak_for', { name: playerName })}
      </button>
      {speech.text && <div className="text-sm italic opacity-80 text-center">“{speech.text}”</div>}
    </div>
  );
}
