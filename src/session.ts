import { z } from 'zod';
import { FORMATS, type Format } from './engine/messages';
import { CHOICES } from './engine/picks';
import { DECISIONS, type Answer, type DecisionId, type Pick } from './engine/types';
import type { TapQuestion } from './share';

// Zod's compiled mode uses eval, which the page's security policy forbids.
z.config({ jitless: true });

export const TABS = ['review', 'questions', 'brief', 'checklist', 'guess', 'changes'] as const;
export type Tab = (typeof TABS)[number];

const ids = DECISIONS.map((d) => d.id) as [DecisionId, ...DecisionId[]];
const TapQuestionShape = z.object({
  kind: z.enum(['style', 'feature', 'text']), text: z.string(), decision: z.enum(ids).optional(), extra: z.string().optional(), about: z.string().optional(),
});

/** Everything after `rewording` is newer than the first release, so each field has a default. */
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
  /** The message is open for editing. The version already read stays until the new one is. */
  editing: z.boolean().default(false),
  picks: z.array(z.object({ id: z.string(), decision: z.enum(ids), question: z.string(), about: z.string().optional(), choice: z.enum(CHOICES) })).default([]),
  /** Which notes the client typed, as opposed to the user. */
  fromClient: z.array(z.string()).default([]),
  /** Links made for the client, so a reply can be matched to its questions. */
  sent: z.array(z.object({ tag: z.string(), questions: z.array(TapQuestionShape) })).default([]),
  /** Reply codes already added. */
  received: z.array(z.string()).default([]),
  /** The user's own draft, for Guess Check. */
  proposal: z.string().default(''),
  /** A later message from the client, not part of the brief until it's added. */
  later: z.string().default(''),
  /** Versions of the brief sent for approval, and the one the client approved. */
  sheets: z.array(z.string()).default([]),
  approval: z.object({ tag: z.string(), on: z.number() }).nullable().default(null),
});
export type Session = z.infer<typeof Session>;
export const readSession = (data: unknown): Session | null => Session.safeParse(data).data ?? null;

export const EMPTY: Session = {
  draft: '', message: null, edits: {}, ticked: [], tab: 'review', answers: [], notes: {}, format: 'chat', rewording: {},
  editing: false, picks: [], fromClient: [], sent: [], received: [], proposal: '', later: '', sheets: [], approval: null,
};

/** Has the user done anything here that would be lost? */
export const hasWork = (s: Session) => Object.keys(s.edits).length + s.answers.length + Object.keys(s.notes).length + s.picks.length > 0;

export type Action =
  | { type: 'draft'; text: string }
  | { type: 'read'; text: string }
  | { type: 'edit-message' }
  | { type: 'keep-message' }
  | { type: 'tab'; tab: Tab }
  | { type: 'edit'; id: DecisionId; text: string }
  | { type: 'tick'; id: string }
  | { type: 'answer'; answer: Omit<Answer, 'id'> }
  | { type: 'unanswer'; id: string }
  | { type: 'unpick'; id: string }
  | { type: 'note'; id: string; text: string }
  | { type: 'format'; format: Format }
  | { type: 'reword'; base: string; text: string }
  | { type: 'sent'; tag: string; questions: TapQuestion[] }
  | { type: 'reply'; code: string; answers: Omit<Answer, 'id'>[]; picks: Omit<Pick, 'id'>[]; notes: Record<string, string> }
  | { type: 'proposal'; text: string }
  | { type: 'later'; text: string }
  | { type: 'add-later'; topics: string[] }
  | { type: 'sheet'; tag: string }
  | { type: 'approve'; tag: string; on: number };

const nextId = (list: { id: string }[]) => Math.max(0, ...list.map((x) => Number(x.id) || 0)) + 1;

export function reduce(s: Session, a: Action): Session {
  switch (a.type) {
    case 'draft': return { ...s, draft: a.text };
    case 'read': return { ...s, draft: a.text, message: a.text, editing: false, tab: 'review' };
    case 'edit-message': return { ...s, draft: s.message ?? s.draft, editing: true };
    case 'keep-message': return { ...s, draft: s.message ?? s.draft, editing: false };
    case 'tab': return { ...s, tab: a.tab };
    case 'edit': {
      const edits = { ...s.edits };
      if (a.text.trim()) edits[a.id] = a.text.trim();
      else delete edits[a.id];
      return { ...s, edits };
    }
    case 'tick':
      return { ...s, ticked: s.ticked.includes(a.id) ? s.ticked.filter((x) => x !== a.id) : [...s.ticked, a.id] };
    case 'answer': return { ...s, answers: [...s.answers, { ...a.answer, id: String(nextId(s.answers)) }] };
    case 'unanswer': return { ...s, answers: s.answers.filter((x) => x.id !== a.id) };
    case 'unpick': return { ...s, picks: s.picks.filter((x) => x.id !== a.id) };
    case 'note': {
      const notes = { ...s.notes };
      if (a.text.trim()) notes[a.id] = a.text.trim();
      else delete notes[a.id];
      return { ...s, notes, fromClient: s.fromClient.filter((x) => x !== a.id) };
    }
    case 'format': return { ...s, format: a.format };
    case 'reword': {
      const rewording = { ...s.rewording };
      if (a.text === a.base) delete rewording[s.format];
      else rewording[s.format] = { base: a.base, text: a.text };
      return { ...s, rewording };
    }
    case 'sent': return { ...s, sent: [...s.sent.filter((x) => x.tag !== a.tag), { tag: a.tag, questions: a.questions }].slice(-20) };
    case 'reply': {
      const answers = a.answers.map((x, i) => ({ ...x, id: String(nextId(s.answers) + i) }));
      const picks = a.picks.map((x, i) => ({ ...x, id: String(nextId(s.picks) + i) }));
      const replaces = (old: Pick) => picks.some((p) => p.decision === old.decision && (p.decision !== 'features' || p.about === old.about));
      return {
        ...s,
        answers: [...s.answers, ...answers],
        picks: [...s.picks.filter((p) => !replaces(p)), ...picks],
        notes: { ...s.notes, ...a.notes },
        fromClient: [...new Set([...s.fromClient, ...Object.keys(a.notes)])],
        received: [...s.received.filter((x) => x !== a.code), a.code].slice(-50),
      };
    }
    case 'proposal': return { ...s, proposal: a.text };
    case 'later': return { ...s, later: a.text };
    // Both messages are read together, so "5 pages" and "8 pages" becomes a question, not a silent change.
    case 'add-later': {
      if (s.message === null || !s.later.trim()) return s;
      const message = `${s.message.trimEnd()}\n\n${s.later.trim()}`;
      // Newer words about the same feature replace an old tap.
      const picks = s.picks.filter((p) => !(p.about && a.topics.includes(p.about)));
      return { ...s, message, draft: message, later: '', picks, tab: 'review' };
    }
    case 'sheet': return { ...s, sheets: [...s.sheets.filter((x) => x !== a.tag), a.tag].slice(-50) };
    case 'approve': return { ...s, approval: { tag: a.tag, on: a.on } };
  }
}
