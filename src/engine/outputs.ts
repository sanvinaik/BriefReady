import { DECISIONS, type Analysis, type DecisionId, type DecisionState, type Finding, type Question } from './types';

export type Edits = Partial<Record<DecisionId, string>>;

const q = (f: Finding) => `“${f.evidence.quote}”`;
const unclearIn = (d: DecisionState) => d.findings.filter((f) => f.label === 'unclear');

/** Why a decision is still open, in one line. */
export function explain(d: DecisionState): string {
  const f = unclearIn(d)[0];
  if (!f || f.label !== 'unclear') {
    const clear = d.findings[0];
    if (!clear) return 'Not mentioned';
    return clear.label === 'confirmed' && clear.ruledOut
      ? `${q(clear)} says what to leave out, not what to include`
      : `${q(clear)} is clear, but not which pages`;
  }
  switch (f.reason) {
    case 'vague': return `${q(f)} can mean different things`;
    case 'undecided': return `${q(f)} isn’t a decision yet`;
    case 'question': return `${q(f)} is a question, not a decision`;
    case 'elsewhere': return `${q(f)} may be about something they already have`;
    case 'relative-date': return `${q(f)} isn’t an exact date`;
    case 'ambiguous-date': return `${q(f)} could be read as two different dates`;
    case 'approximate': return `${q(f)} is a rough figure`;
    case 'weak-refusal': return `${q(f)} doesn’t say what they do want`;
    case 'conflict': return `${unclearIn(d).filter((x) => x.label === 'unclear' && x.reason === 'conflict').map(q).join(' and ')} don’t agree`;
    case 'other-subject': return `${q(f)} may be about something else`;
    case 'incomplete': return `${q(f)} doesn’t say who will provide it`;
  }
}

function ask(d: DecisionState): string {
  const base = DECISIONS.find((x) => x.id === d.id)!.question;
  const f = unclearIn(d)[0];
  if (!f || f.label !== 'unclear') return base;
  if (f.reason === 'conflict') {
    const quotes = [...new Set(unclearIn(d).filter((x) => x.label === 'unclear' && x.reason === 'conflict').map(q))];
    return `You mentioned both ${quotes.join(' and ')}. Which one is right?`;
  }
  switch (d.id) {
    case 'branding': return f.reason === 'vague' ? `Can you share two or three sites that feel ${q(f)} to you?` : base;
    case 'features': return f.reason === 'vague' ? base : `You mentioned ${f.topic}. Should that be part of this project?`;
    case 'deadline': return f.reason === 'other-subject' ? base : `You said ${q(f)}. What exact date does it need to be live?`;
    case 'budget': return f.reason === 'approximate' ? `You said ${q(f)}. What is the most you want to spend?` : base;
    case 'scope': return f.reason === 'question' ? base : `You said ${q(f)}. Which pages do you need?`;
    default: return base;
  }
}

// Scope, deadline, content and budget first: nothing can be planned without them.
const ORDER: DecisionId[] = [
  'scope', 'features', 'deadline', 'content', 'budget', 'branding', 'hosting',
  'finished', 'devices', 'services', 'upkeep', 'languages', 'accessibility',
];
export const MAX_QUESTIONS = 8;

export const filledIn = (edits: Edits, id: DecisionId) => !!edits[id]?.trim();

export function questions(a: Analysis, edits: Edits): Question[] {
  return ORDER.map((id) => a.decisions.find((d) => d.id === id)!)
    .filter((d) => d.label !== 'confirmed' && !filledIn(edits, d.id))
    .slice(0, MAX_QUESTIONS)
    .map((d) => ({ decision: d.id, text: ask(d), why: explain(d) }));
}

export type Counts = { confirmed: number; unclear: number; missing: number; edited: number };

export function count(a: Analysis, edits: Edits): Counts {
  const c: Counts = { confirmed: 0, unclear: 0, missing: 0, edited: 0 };
  for (const d of a.decisions) c[filledIn(edits, d.id) ? 'edited' : d.label]++;
  return c;
}

export const clippings = (d: DecisionState) => d.findings.filter((f) => f.label === 'confirmed' && !f.ruledOut && !f.partial);
export const ruledOut = (a: Analysis) => a.findings.filter((f) => f.label === 'confirmed' && f.ruledOut);
export const checklist = (a: Analysis) => a.findings.filter((f) => f.label === 'confirmed' && !f.ruledOut);

export type BriefLine = { id: DecisionId; name: string } & (
  | { from: 'client'; quotes: string[] }
  | { from: 'you'; text: string }
  | { from: 'open'; note: string }
);

export function brief(a: Analysis, edits: Edits): BriefLine[] {
  return a.decisions.map((d) => {
    const head = { id: d.id, name: d.name };
    if (filledIn(edits, d.id)) return { ...head, from: 'you', text: edits[d.id]!.trim() };
    if (d.label === 'confirmed') return { ...head, from: 'client', quotes: clippings(d).map((f) => f.evidence.quote) };
    return { ...head, from: 'open', note: explain(d) };
  });
}

export function briefText(a: Analysis, edits: Edits, markdown: boolean): string {
  // Pasted text can contain Markdown or HTML of its own; it must come out as the client typed it.
  const safe = (s: string) => (markdown ? s.replace(/\s+/g, ' ').replace(/[\\`*_[\]<>#|]/g, '\\$&') : s);
  const lines = brief(a, edits).map((l) => {
    const name = markdown ? `- **${l.name}:**` : `${l.name}:`;
    if (l.from === 'client') return `${name} ${l.quotes.map((x) => `“${safe(x)}”`).join(', ')} (from the client)`;
    if (l.from === 'you') return `${name} ${safe(l.text)} (added by us)`;
    return `${name} To be confirmed (${safe(l.note)})`;
  });
  const out = ruledOut(a);
  const title = markdown ? '# Website brief' : 'Website brief';
  const tail = out.length
    ? [markdown ? '\n## Not included\n' : '\nNot included', ...out.map((f) => `${markdown ? '- ' : ''}“${safe(f.evidence.quote)}”`)]
    : [];
  return [title, '', ...lines, ...tail].join('\n');
}

export const questionsText = (qs: Question[]) => qs.map((x, i) => `${i + 1}. ${x.text}`).join('\n');
