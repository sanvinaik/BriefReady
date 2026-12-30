import { z } from 'zod';
import { FORMATS, type Format } from './engine/messages';
import { DECISIONS, type Answer, type DecisionId } from './engine/types';

// Zod's compiled mode uses eval, which the page's security policy forbids.
z.config({ jitless: true });

export const TABS = ['review', 'brief', 'checklist', 'questions'] as const;
export type Tab = (typeof TABS)[number];

const ids = DECISIONS.map((d) => d.id) as [DecisionId, ...DecisionId[]];

const Session = z.object({
  draft: z.string(),
  message: z.string().nullable(),
  edits: z.partialRecord(z.enum(ids), z.string()),
  ticked: z.array(z.string()),
  tab: z.enum(TABS),
  answers: z
    .array(z.object({
      id: z.string(), decision: z.enum(ids), question: z.string(), about: z.string().optional(), yesNo: z.boolean().optional(), text: z.string(),
    }))
    .default([]),
  notes: z.record(z.string(), z.string()).default({}),
  format: z.enum(FORMATS).default('chat'),
  /** The user's rewording of a message, kept only while the message it was based on still applies. */
  rewording: z.partialRecord(z.enum(FORMATS), z.object({ base: z.string(), text: z.string() })).default({}),
});
export type Session = z.infer<typeof Session>;

export const EMPTY: Session = { draft: '', message: null, edits: {}, ticked: [], tab: 'review', answers: [], notes: {}, format: 'chat', rewording: {} };
const KEY = 'briefready.session.v1';

/**
 * Only the message and the user's own work are saved, never the findings.
 * Reopening the page reads the message again, so a label can't be forged or go stale.
 */
export function load(): Session {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? Session.parse(JSON.parse(raw)) : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function save(s: Session): boolean {
  try {
    if (s === EMPTY) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

export type Action =
  | { type: 'draft'; text: string }
  | { type: 'read'; text: string }
  | { type: 'back' }
  | { type: 'tab'; tab: Tab }
  | { type: 'edit'; id: DecisionId; text: string }
  | { type: 'tick'; id: string }
  | { type: 'answer'; answer: Omit<Answer, 'id'> }
  | { type: 'unanswer'; id: string }
  | { type: 'note'; id: string; text: string }
  | { type: 'format'; format: Format }
  | { type: 'reword'; base: string; text: string }
  | { type: 'clear' };

export function reduce(s: Session, a: Action): Session {
  switch (a.type) {
    case 'draft': return { ...s, draft: a.text };
    case 'read': return { ...s, draft: a.text, message: a.text, tab: 'review' };
    case 'back': return { ...s, draft: s.message ?? s.draft, message: null };
    case 'tab': return { ...s, tab: a.tab };
    case 'edit': {
      const edits = { ...s.edits };
      if (a.text.trim()) edits[a.id] = a.text.trim();
      else delete edits[a.id];
      return { ...s, edits };
    }
    case 'tick':
      return { ...s, ticked: s.ticked.includes(a.id) ? s.ticked.filter((x) => x !== a.id) : [...s.ticked, a.id] };
    case 'answer': {
      const id = String(Math.max(0, ...s.answers.map((x) => Number(x.id) || 0)) + 1);
      return { ...s, answers: [...s.answers, { ...a.answer, id }] };
    }
    case 'unanswer': return { ...s, answers: s.answers.filter((x) => x.id !== a.id) };
    case 'note': {
      const notes = { ...s.notes };
      if (a.text.trim()) notes[a.id] = a.text.trim();
      else delete notes[a.id];
      return { ...s, notes };
    }
    case 'format': return { ...s, format: a.format };
    case 'reword': {
      const rewording = { ...s.rewording };
      if (a.text === a.base) delete rewording[s.format];
      else rewording[s.format] = { base: a.base, text: a.text };
      return { ...s, rewording };
    }
    case 'clear': return EMPTY;
  }
}
