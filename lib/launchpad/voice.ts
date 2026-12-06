/**
 * Voice input for the assistants: the browser's own speech recognition turns speech into text in the question
 * box. Nothing is sent until the customer presses Send, and spoken words are never treated as commands: they
 * only ever become the text of a question. No audio reaches our servers.
 */

/** Adds newly heard words to what's already in the box. */
export function joinTranscript(current: string, heard: string): string {
  const h = heard.replace(/\s+/g, ' ').trim();
  if (!h) return current;
  const c = current.replace(/\s+$/, '');
  if (!c) return h.charAt(0).toUpperCase() + h.slice(1);
  return `${c} ${h}`;
}

/** Plain words for the browser's speech errors. null: nothing worth showing (stopped on purpose). */
export function speechErrorMessage(code: string): string | null {
  switch (code) {
    case 'aborted': return null;
    case 'no-speech': return 'I didn’t hear anything. Tap the microphone and try again, or type instead.';
    case 'not-allowed':
    case 'service-not-allowed': return 'The microphone is blocked for this site. Allow it in your browser’s site settings, or type instead.';
    case 'audio-capture': return 'No microphone was found. You can type instead.';
    case 'network': return 'Voice input needs an internet connection. You can type instead.';
    case 'language-not-supported': return 'Voice input doesn’t support your browser’s language yet. You can type instead.';
    default: return 'Voice input stopped. You can try again or type instead.';
  }
}
