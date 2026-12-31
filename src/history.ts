import { z } from 'zod';
import { EMPTY, readSession, type Session } from './session';

/**
 * Each brief has its own key, so two tabs can't overwrite each other's work, and one
 * damaged brief can't take the others with it. Findings are never saved: opening a
 * brief reads the message again, so a label can't be forged or go stale.
 */
const BRIEF = 'briefready.brief.';
const CURRENT = 'briefready.current';
const SETTINGS = 'briefready.settings';
const OLD = 'briefready.session.v1';

export type Saved = { id: string; name: string; updated: number; session: Session };
const Shell = z.object({ version: z.literal(2), id: z.string().min(1), name: z.string(), updated: z.number(), session: z.unknown() });

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
export const blank = (session: Session = EMPTY): Saved => ({ id: newId(), name: '', updated: Date.now(), session });

/** Nothing typed and nothing read, so not worth a place in the list. */
export const isBlank = (b: Saved) => b.session.message === null && !b.session.draft.trim();
export const title = (b: Saved) => {
  if (b.name) return b.name;
  const text = (b.session.message ?? b.session.draft).trim().replace(/\s+/g, ' ');
  return text.length > 60 ? `${text.slice(0, 57).trimEnd()}…` : text || 'New brief';
};

function parse(raw: string | null): Saved | null {
  if (!raw) return null;
  try {
    const shell = Shell.parse(JSON.parse(raw));
    const session = readSession(shell.session);
    return session && { id: shell.id, name: shell.name, updated: shell.updated, session };
  } catch {
    return null;
  }
}

const briefKeys = () => Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!).filter((k) => k.startsWith(BRIEF));

export function list(): { briefs: Saved[]; damaged: string[] } {
  const briefs: Saved[] = [];
  const damaged: string[] = [];
  try {
    for (const key of briefKeys()) {
      const b = parse(localStorage.getItem(key));
      if (b && key === BRIEF + b.id) briefs.push(b);
      else damaged.push(key);
    }
  } catch { /* Storage is blocked: there is no history to show. */ }
  return { briefs: briefs.sort((a, b) => b.updated - a.updated), damaged };
}

export function save(b: Saved): boolean {
  try {
    if (isBlank(b)) localStorage.removeItem(BRIEF + b.id);
    else localStorage.setItem(BRIEF + b.id, JSON.stringify({ version: 2, ...b }));
    if (isBlank(b)) localStorage.removeItem(CURRENT);
    else localStorage.setItem(CURRENT, b.id);
    sessionStorage.setItem(CURRENT, b.id);
    return true;
  } catch {
    return false;
  }
}

/** Saves a brief that isn't the one on screen. */
export function rewrite(b: Saved): boolean {
  try {
    localStorage.setItem(BRIEF + b.id, JSON.stringify({ version: 2, ...b }));
    return true;
  } catch {
    return false;
  }
}

/** Links and replies stay with the original, or a reply could belong to both. */
export const copy = (b: Saved): Saved => ({ ...blank({ ...b.session, sent: [], received: [], sheets: [], approval: null }), name: `${title(b)} (copy)` });

export function remove(key: string) {
  try {
    localStorage.removeItem(key.startsWith(BRIEF) ? key : BRIEF + key);
  } catch { /* Nothing was saved. */ }
}

/** The one brief the first release could save. Its old copy goes only once the new one is written. */
function migrate(): Saved | null {
  const raw = localStorage.getItem(OLD);
  if (!raw) return null;
  let session: Session | null = null;
  try { session = readSession(JSON.parse(raw)); } catch { /* Damaged: handled below. */ }
  if (!session || (session.message === null && !session.draft.trim())) {
    localStorage.removeItem(OLD);
    return null;
  }
  const b = blank(session);
  if (save(b)) localStorage.removeItem(OLD);
  return b;
}

/** The brief this tab had open, or the last one open anywhere. */
export function open(): Saved {
  try {
    const moved = migrate();
    if (moved) return moved;
    const id = sessionStorage.getItem(CURRENT) ?? localStorage.getItem(CURRENT);
    return (id && parse(localStorage.getItem(BRIEF + id))) || blank();
  } catch {
    return blank();
  }
}

export function clearAll() {
  try {
    for (const key of [...briefKeys(), CURRENT, SETTINGS, OLD]) localStorage.removeItem(key);
    sessionStorage.removeItem(CURRENT);
  } catch { /* Nothing was saved. */ }
}

export const wantsAi = (): boolean => {
  try { return localStorage.getItem(SETTINGS) === '{"ai":true}'; } catch { return false; }
};
export const setWantsAi = (on: boolean) => {
  try {
    if (on) localStorage.setItem(SETTINGS, '{"ai":true}');
    else localStorage.removeItem(SETTINGS);
  } catch { /* The choice lasts until the page closes. */ }
};
