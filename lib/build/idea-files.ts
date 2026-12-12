'use client';

/**
 * Photos and videos added in the home page's prompt box (the + button), kept in this browser until the project
 * exists. They survive sign-up and payment like the idea text does, but files are too big for localStorage, so
 * they go in IndexedDB. Nothing leaves the browser until /build creates the project and uploads them.
 */

const DB = 'rg-build';
const STORE = 'idea-files';
const KEY = 'pending';

export const IDEA_MAX_FILES = 6;
export const IDEA_MAX_PHOTO = 15 * 1024 * 1024;
export const IDEA_MAX_VIDEO = 40 * 1024 * 1024;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const req = work(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

/** Replaces what's kept with these files (none clears it). Storage blocked: the files are just not kept. */
export async function keepIdeaFiles(files: File[]): Promise<void> {
  try {
    if (files.length) await run('readwrite', (s) => s.put(files.map((f) => ({ name: f.name, type: f.type, blob: f })), KEY));
    else await run('readwrite', (s) => s.delete(KEY));
  } catch { /* private mode or storage blocked */ }
}

export async function loadIdeaFiles(): Promise<File[]> {
  try {
    const kept = await run<{ name: string; type: string; blob: Blob }[]>('readonly', (s) => s.get(KEY));
    return (kept ?? []).map((k) => new File([k.blob], k.name, { type: k.type }));
  } catch {
    return [];
  }
}

export const clearIdeaFiles = () => keepIdeaFiles([]);

/** Why a file can't be added, or null when it can. */
export function ideaFileProblem(f: File): string | null {
  const video = f.type.startsWith('video/');
  if (!video && !f.type.startsWith('image/')) return `“${f.name}” isn’t a photo or video.`;
  if (video && f.size > IDEA_MAX_VIDEO) return `“${f.name}” is over 40 MB. Use a shorter or smaller video.`;
  if (!video && f.size > IDEA_MAX_PHOTO) return `“${f.name}” is over 15 MB. Use a smaller photo.`;
  return null;
}
