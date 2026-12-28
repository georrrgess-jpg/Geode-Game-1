/** The save as a line of text, to carry it to another phone or browser and back. */
import type { SaveState } from '../shared/types';
import { sanitizeSave } from './storage';

const MARK = 'GEODE8.';

export function saveToText(state: Readonly<SaveState>): string {
  const bytes = new TextEncoder().encode(JSON.stringify(state));
  let raw = '';
  // in slices: a long save is more than one call can take as arguments
  for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return MARK + btoa(raw);
}

/** The save in a text, made safe, or null if there is none in it. Spaces and line breaks from a chat or mail do no harm. */
export function textToSave(text: string): SaveState | null {
  const clean = text.replace(/\s+/g, '');
  if (!clean.startsWith(MARK)) return null;
  try {
    const raw = atob(clean.slice(MARK.length));
    const found: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))));
    if (typeof found !== 'object' || found === null || (found as { version?: unknown }).version !== 2) return null;
    return sanitizeSave(found);
  } catch {
    return null;
  }
}
