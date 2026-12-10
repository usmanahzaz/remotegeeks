/**
 * Files a customer added to a message (the + button), written into the message so Geekie gets their exact addresses.
 * Shared by the server (writing it) and the builder (showing the files as pictures instead of addresses).
 */
export type Upload = { name: string; url: string; kind: 'photo' | 'video'; width: number | null; height: number | null; label: string };

export const FILES_MARK = '\n\nFiles I added (use these exact addresses):';

export function filesNote(uploads: Upload[]): string {
  if (!uploads.length) return '';
  return FILES_MARK + uploads.map((u) => `\n- ${u.kind} “${u.label}”: ${u.url}${u.width && u.height ? ` (${u.width}×${u.height})` : ''}`).join('');
}

/** A message's own words and the files listed after them. */
export function splitFiles(text: string): { text: string; files: { kind: 'photo' | 'video'; label: string; url: string }[] } {
  const at = text.indexOf(FILES_MARK);
  if (at < 0) return { text, files: [] };
  const files = text.slice(at + FILES_MARK.length).split('\n').map((line) => /^- (photo|video) “(.*)”: (https?:\/\/\S+)/.exec(line)).filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ kind: m[1] as 'photo' | 'video', label: m[2], url: m[3] }));
  return { text: text.slice(0, at), files };
}
