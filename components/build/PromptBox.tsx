'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { BuildIcon, type BuildIconName } from './BuildIcon';
import s from './build.module.css';

export const IDEA_KEY = 'rg-build-idea';
const MIN = 8;
const MAX = 4000;

/**
 * The "What do you want to build?" box. The idea is kept in this browser (localStorage) and /build picks it
 * up, so it survives sign-up and payment without going into the address bar.
 */
export function PromptBox({
  placeholders,
  button,
  hint,
  chips,
  onIdea,
}: {
  placeholders: string[];
  button: string;
  hint: string;
  chips: { label: string; icon: BuildIconName; prompt: string }[];
  /** Instead of opening /build: hand the idea to the page this box is on */
  onIdea?: (idea: string) => void;
}) {
  const router = useRouter();
  const ref = useRef<HTMLTextAreaElement>(null);
  const [idea, setIdea] = useState('');
  const [error, setError] = useState('');
  const [tip, setTip] = useState(0);
  const [focused, setFocused] = useState(false);

  // Rotate the example ideas while the box is empty and not being typed in
  useEffect(() => {
    if (idea || focused || placeholders.length < 2) return;
    const t = window.setInterval(() => setTip((i) => (i + 1) % placeholders.length), 3500);
    return () => window.clearInterval(t);
  }, [idea, focused, placeholders.length]);

  // Bring back an idea typed earlier in this tab
  useEffect(() => {
    try {
      const saved = localStorage.getItem(IDEA_KEY);
      if (saved) setIdea(saved);
    } catch { /* storage blocked */ }
  }, []);

  const submit = () => {
    const text = idea.trim();
    if (text.length < MIN) {
      setError('Tell us a little more about what you want to build.');
      ref.current?.focus();
      return;
    }
    try { localStorage.setItem(IDEA_KEY, text.slice(0, MAX)); } catch { /* storage blocked: /build asks again */ }
    if (onIdea) onIdea(text.slice(0, MAX));
    else router.push('/build');
  };

  // After a chip fills the box, put the cursor at the end once the new text is on screen
  const caret = useRef<number | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (caret.current === null || !el) return;
    el.focus();
    el.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [idea]);

  const pickChip = (prompt: string) => {
    if (prompt === idea) { ref.current?.focus(); ref.current?.setSelectionRange(prompt.length, prompt.length); return; }
    caret.current = prompt.length;
    setIdea(prompt);
    setError('');
  };

  return (
    <div className={s.promptWrap}>
      <form
        className={`${s.prompt} ${error ? s.promptError : ''}`}
        onSubmit={(e) => { e.preventDefault(); submit(); }}
      >
        <label htmlFor="build-idea" className="sr-only">What do you want to build?</label>
        <textarea
          id="build-idea"
          ref={ref}
          value={idea}
          maxLength={MAX}
          rows={3}
          placeholder={placeholders[tip] ?? 'What do you want to build?'}
          aria-invalid={!!error}
          aria-describedby={error ? 'build-idea-error' : undefined}
          onChange={(e) => { setIdea(e.target.value); if (error) setError(''); }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); }
          }}
        />
        <div className={s.promptBar}>
          <span className={s.promptHint}>{hint}</span>
          <button type="submit" className="btn btn--dark btn--sm">
            {button}
            <Icon name="arrow" size={16} strokeWidth={2} className="arrow" />
          </button>
        </div>
      </form>
      {error && <p id="build-idea-error" role="alert" className={s.promptErrorText}>{error}</p>}
      <div className={s.chips} role="group" aria-label="Start from an idea">
        {chips.map((c) => (
          <button key={c.label} type="button" className={s.chip} onClick={() => pickChip(c.prompt)}>
            <BuildIcon name={c.icon} size={16} />
            {c.label}
          </button>
        ))}
      </div>
    </div>
  );
}
