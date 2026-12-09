'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/Icon';
import { ideaKinds, shuffleIdeas, type BuildIdeaKind } from '@/content/build-ideas';
import { BuildIcon } from './BuildIcon';
import s from './build.module.css';

export const IDEA_KEY = 'rg-build-idea';
/** Other parts of the page open the idea picker for a kind with: dispatchEvent(new CustomEvent(PICK_EVENT, { detail: 'website' })) */
export const PICK_EVENT = 'rg-build-pick';
const MIN = 8;
const MAX = 4000;

/**
 * The "What do you want to build?" box. The idea is kept in this browser (localStorage) and /build picks it
 * up, so it survives sign-up and payment without going into the address bar.
 *
 * Under it, idea chips (Website, App…) open a picker that asks what it is for and writes a full prompt.
 */
export function PromptBox({
  placeholders,
  button,
  hint,
  onIdea,
}: {
  placeholders: string[];
  button: string;
  hint: string;
  /** Instead of opening /build: hand the idea to the page this box is on */
  onIdea?: (idea: string) => void;
}) {
  const router = useRouter();
  const ref = useRef<HTMLTextAreaElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const [idea, setIdea] = useState('');
  const [error, setError] = useState('');
  const [tip, setTip] = useState(0);
  const [focused, setFocused] = useState(false);
  const [open, setOpen] = useState<BuildIdeaKind | null>(null);
  const [flash, setFlash] = useState(false);
  const shuffleAt = useRef(-1);
  const typing = useRef<number | null>(null);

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

  // Grow the box with the text (up to a limit, then it scrolls)
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [idea]);

  const stopTyping = () => {
    if (typing.current !== null) cancelAnimationFrame(typing.current);
    typing.current = null;
  };
  useEffect(() => stopTyping, []);

  /** Put a written prompt in the box: typed out quickly (instantly with reduced motion), then the cursor at the end */
  const fill = useCallback((text: string) => {
    stopTyping();
    setError('');
    setFlash(false);
    requestAnimationFrame(() => setFlash(true));
    const done = () => {
      typing.current = null;
      const el = ref.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      el.setSelectionRange(text.length, text.length);
      el.scrollTop = el.scrollHeight;
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setIdea(text); requestAnimationFrame(done); return; }
    const start = performance.now();
    const ms = Math.min(900, 250 + text.length * 2.5);
    const step = (now: number) => {
      const n = Math.ceil(text.length * Math.min(1, (now - start) / ms));
      setIdea(text.slice(0, n));
      if (n < text.length) typing.current = requestAnimationFrame(step);
      else done();
    };
    typing.current = requestAnimationFrame(step);
  }, []);

  const submit = () => {
    stopTyping();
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

  const shuffle = () => {
    setOpen(null);
    let i = Math.floor(Math.random() * shuffleIdeas.length);
    if (shuffleIdeas.length > 1 && i === shuffleAt.current) i = (i + 1) % shuffleIdeas.length;
    shuffleAt.current = i;
    fill(shuffleIdeas[i]);
  };

  // Close the picker on Escape or a click outside it
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(null); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(null);
      wrapRef.current?.querySelector<HTMLButtonElement>(`[data-kind="${open.id}"]`)?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  // Open the picker from elsewhere on the page ("Build a website" buttons further down)
  useEffect(() => {
    const onPick = (e: Event) => {
      const kind = ideaKinds.find((k) => k.id === (e as CustomEvent<string>).detail);
      if (!kind) return;
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      ref.current?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
      setOpen(kind);
    };
    window.addEventListener(PICK_EVENT, onPick);
    return () => window.removeEventListener(PICK_EVENT, onPick);
  }, []);

  return (
    <div className={s.promptWrap} ref={wrapRef}>
      <form
        className={`${s.prompt} ${error ? s.promptError : ''} ${flash ? s.promptFlash : ''}`}
        onSubmit={(e) => { e.preventDefault(); submit(); }}
        onAnimationEnd={() => setFlash(false)}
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
          onChange={(e) => { stopTyping(); setIdea(e.target.value); if (error) setError(''); }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); }
          }}
        />
        <div className={s.promptBar}>
          <button type="button" className={s.shuffle} onClick={shuffle}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
            </svg>
            Shuffle
          </button>
          <span className={s.promptHint}>{hint}</span>
          <button type="submit" className={`btn btn--dark btn--sm ${s.promptSend}`}>
            {button}
            <Icon name="arrow" size={16} strokeWidth={2} className="arrow" />
          </button>
        </div>
      </form>
      {error && <p id="build-idea-error" role="alert" className={s.promptErrorText}>{error}</p>}

      <div className={s.chipsArea}>
        <div className={s.chips} role="group" aria-label="Start from an idea">
          {ideaKinds.map((k) => {
            const on = open?.id === k.id;
            return (
              <button
                key={k.id}
                type="button"
                data-kind={k.id}
                className={`${s.chip} ${on ? s.chipOn : ''}`}
                aria-expanded={on}
                aria-controls={on ? panelId : undefined}
                onClick={() => setOpen(on ? null : k)}
              >
                <BuildIcon name={k.icon} size={16} />
                {k.label}
                <Icon name="chevron" size={14} strokeWidth={2} className={s.chipCaret} />
              </button>
            );
          })}
        </div>
        {open && (
          <IdeaPicker
            key={open.id}
            id={panelId}
            kind={open}
            onPick={(text) => { setOpen(null); fill(text); }}
            onClose={() => setOpen(null)}
          />
        )}
      </div>
    </div>
  );
}

function IdeaPicker({ id, kind, onPick, onClose }: { id: string; kind: BuildIdeaKind; onPick: (prompt: string) => void; onClose: () => void }) {
  const [own, setOwn] = useState('');
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => { first.current?.focus({ preventScroll: true }); }, []);

  const writeOwn = () => {
    const niche = own.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (niche) onPick(kind.custom.replace('{niche}', niche));
  };

  return (
    <div id={id} className={s.picker} role="dialog" aria-label={kind.ask}>
      <div className={s.pickerHead}>
        <span className={s.pickerIcon}><BuildIcon name={kind.icon} size={18} /></span>
        <p className={s.pickerAsk}>{kind.ask}</p>
        <button type="button" className={s.pickerClose} onClick={onClose} aria-label="Close">
          <Icon name="close" size={16} strokeWidth={2} />
        </button>
      </div>
      <div className={s.pickerGrid}>
        {kind.ideas.map((x, i) => (
          <button key={x.label} ref={i === 0 ? first : undefined} type="button" className={s.pickerItem} onClick={() => onPick(x.prompt)}>
            <b>{x.label}</b>
            <span>{x.hint}</span>
          </button>
        ))}
      </div>
      <form className={s.pickerOwn} onSubmit={(e) => { e.preventDefault(); writeOwn(); }}>
        <label htmlFor={`${id}-own`} className="sr-only">Something else? Type your business</label>
        <input
          id={`${id}-own`}
          value={own}
          maxLength={80}
          onChange={(e) => setOwn(e.target.value)}
          placeholder={`Something else? ${kind.placeholder}`}
          autoComplete="off"
        />
        <button type="submit" className="btn btn--dark btn--sm" disabled={!own.trim()}>
          <Icon name="sparkle" size={15} strokeWidth={2} />
          Write my prompt
        </button>
      </form>
    </div>
  );
}
