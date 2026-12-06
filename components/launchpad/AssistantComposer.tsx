'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/Icon';
import { joinTranscript, speechErrorMessage } from '@/lib/launchpad/voice';
import s from './assistant.module.css';

/* The browser's speech recognition (Chrome, Edge, Safari). Not in every browser: the microphone only shows where it exists. */
type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
const recognitionClass = (): (new () => Recognition) | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

const QUIET_MS = 4000; // stop after this long without new words
const FIRST_WORD_MS = 8000; // …or this long before the first word
const MAX_MS = 60_000;

/** Speech → text for the question box. Asks for the microphone only when started (a tap), never before. */
function useDictation(onHeard: (text: string) => void) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const timers = useRef<{ quiet?: ReturnType<typeof setTimeout>; max?: ReturnType<typeof setTimeout> }>({});
  const heard = useRef(onHeard);
  heard.current = onHeard;

  useEffect(() => {
    setSupported(recognitionClass() !== null);
    return () => { rec.current?.abort(); clearTimeout(timers.current.quiet); clearTimeout(timers.current.max); };
  }, []);

  const stop = useCallback(() => rec.current?.stop(), []);
  const quietIn = (ms: number) => { clearTimeout(timers.current.quiet); timers.current.quiet = setTimeout(() => rec.current?.stop(), ms); };

  const start = useCallback(() => {
    const Rec = recognitionClass();
    if (!Rec || rec.current) return;
    const r = new Rec();
    r.lang = navigator.language || 'en-US';
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      let done = '';
      let partial = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) done += res[0].transcript; else partial += res[0].transcript;
      }
      if (done.trim()) heard.current(done);
      setInterim(partial.trim());
      quietIn(QUIET_MS);
    };
    r.onerror = (e) => setError(speechErrorMessage(e.error));
    r.onend = () => {
      clearTimeout(timers.current.quiet); clearTimeout(timers.current.max);
      rec.current = null; setListening(false); setInterim('');
    };
    rec.current = r;
    setError(null);
    try {
      r.start(); // the browser asks for the microphone here, the first time
      setListening(true);
      quietIn(FIRST_WORD_MS);
      timers.current.max = setTimeout(() => rec.current?.stop(), MAX_MS);
    } catch {
      rec.current = null;
      setError(speechErrorMessage('start-failed'));
    }
  }, []);

  return { supported, listening, interim, error, start, stop };
}

/**
 * The question box under both assistants: type, or tap the microphone and speak. What was heard goes into the box
 * for the customer to check and edit; only the Send button (or Enter) sends it. Spoken words are never commands.
 * `onSend` resolves false when the question wasn't accepted, and the text comes back for another try.
 */
export function AssistantComposer({ onSend, pending, placeholder }: { onSend: (text: string, spoken: boolean) => Promise<boolean>; pending: boolean; placeholder: string }) {
  const [q, setQ] = useState('');
  const [spoken, setSpoken] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const voice = useDictation((text) => { setQ((cur) => joinTranscript(cur, text).slice(0, 2000)); setSpoken(true); });

  const send = async () => {
    const t = q.trim();
    if (!t || pending || voice.listening) return;
    const wasSpoken = spoken;
    setQ(''); setSpoken(false);
    if (!(await onSend(t, wasSpoken))) { setQ(t); setSpoken(wasSpoken); }
  };

  const toggleMic = () => {
    if (voice.listening) { voice.stop(); box.current?.focus(); } else voice.start();
  };

  return (
    <div className={s.composer}>
      {voice.listening && (
        <div className={s.listening} role="status">
          <span className={s.listenDot} aria-hidden="true" />
          <span><strong>Listening…</strong> {voice.interim ? <span className={s.interim}>{voice.interim}</span> : 'Speak your question, then tap the microphone to stop.'}</span>
        </div>
      )}
      {!voice.listening && spoken && q.trim() && (
        <p className={s.voiceNote}>Check what I heard and fix anything, then press Send. Changes always need a tap to confirm, and payments are never done by voice.</p>
      )}
      {voice.error && <p className={s.voiceError} role="alert">{voice.error}</p>}
      <form className={s.form} onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <textarea ref={box} className={s.input} value={q} rows={2} maxLength={2000} aria-label="Ask the assistant"
          placeholder={voice.listening ? 'Listening…' : placeholder}
          onChange={(e) => { setQ(e.target.value); if (!e.target.value.trim()) setSpoken(false); }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && voice.listening) { e.preventDefault(); voice.stop(); }
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); }
          }} />
        {voice.supported && (
          <button type="button" className={`${s.mic} ${voice.listening ? s.micOn : ''}`} onClick={toggleMic} aria-pressed={voice.listening}
            aria-label={voice.listening ? 'Stop listening' : 'Speak your question'} title={voice.listening ? 'Stop listening' : 'Speak your question'}>
            <Icon name="mic" size={16} />
          </button>
        )}
        <button type="submit" className={s.send} disabled={pending || voice.listening || !q.trim()} aria-label="Send"><Icon name="arrow" size={16} /></button>
      </form>
    </div>
  );
}
