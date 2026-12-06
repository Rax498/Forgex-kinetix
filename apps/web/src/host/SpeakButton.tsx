// Laptop Speak button (browser speech, fallback when Hey Koala voice is off):
// hold to talk, release to send the answer for whoever's turn it is.
import { pack, t } from '../i18n';
import { MicIcon } from '../icons';
import { useSpeech } from '../speech';

export function SpeakButton({ lang, playerName, onText }: { lang: string; playerName: string; onText: (text: string) => void }) {
  const speech = useSpeech(pack(lang).speechCode, onText);
  if (!speech.supported) return null;
  return (
    <div className="space-y-2">
      <button
        className={`btn btn-block gap-2 ${speech.listening ? 'btn-error' : 'btn-outline'}`}
        onPointerDown={speech.start}
        onPointerUp={speech.stop}
        onPointerLeave={() => speech.listening && speech.stop()}
      >
        <MicIcon size={16} />
        {speech.listening ? t(lang, 'listening') : t(lang, 'speak_for', { name: playerName })}
      </button>
      {speech.text && <p className="text-sm italic text-base-content/70 text-center">"{speech.text}"</p>}
    </div>
  );
}
