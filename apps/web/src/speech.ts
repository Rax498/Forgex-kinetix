// Browser speech-to-text (Chrome / Edge / Android Chrome). Fallback until Hey Koala voice is wired in.
import { useCallback, useEffect, useRef, useState } from 'react';

// The Web Speech API is not in TypeScript's DOM types yet.
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start(): void;
  stop(): void;
}
type RecognitionCtor = new () => Recognition;
const Ctor: RecognitionCtor | undefined =
  typeof window === 'undefined'
    ? undefined
    : ((window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: RecognitionCtor }).webkitSpeechRecognition);

/**
 * start() begins listening; stop() ends it and calls onDone(text) with what was heard.
 * `text` updates live while speaking.
 */
export function useSpeech(speechCode: string, onDone: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [text, setText] = useState('');
  const rec = useRef<Recognition | null>(null);
  const heard = useRef('');
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => () => rec.current?.stop(), []);

  const start = useCallback(() => {
    if (!Ctor || rec.current) return;
    const r = new Ctor();
    r.lang = speechCode;
    r.interimResults = true;
    r.continuous = true;
    heard.current = '';
    setText('');
    r.onresult = (e) => {
      heard.current = Array.from(e.results, (res) => res[0].transcript).join(' ').trim();
      setText(heard.current);
    };
    r.onerror = (e) => console.warn('[speech]', e.error);
    r.onend = () => {
      rec.current = null;
      setListening(false);
      if (heard.current) done.current(heard.current);
    };
    rec.current = r;
    r.start();
    setListening(true);
  }, [speechCode]);

  const stop = useCallback(() => rec.current?.stop(), []);

  return { supported: !!Ctor, listening, text, start, stop };
}
