import { followUps, type FollowUp } from './followUps';
import { choiceName, isIn, pickText } from './picks';
import { DECISIONS, type Analysis, type DecisionId, type DecisionState, type Finding, type Pick, type Question } from './types';

export type Edits = Partial<Record<DecisionId, string>>;

const q = (f: Finding) => `“${f.evidence.quote}”`;
const unclearIn = (d: DecisionState) => d.findings.filter((f) => f.label === 'unclear');

/** Why a decision is still open, in one line. */
export function explain(d: DecisionState): string {
  const f = unclearIn(d)[0];
  if (!f && d.open) {
    const said = d.findings.map(q).join(' and ');
    return d.open === 'text' ? `${said} doesn’t say who writes the text` : `${said} doesn’t say who provides the photos`;
  }
  if (!f || f.label !== 'unclear') {
    const clear = d.findings[0];
    const put = d.picks.find((p) => !isIn(p));
    if (put) return `The client picked “${choiceName(put.choice)}” for ${pickText(put)}, but hasn’t said what to include`;
    if (!clear) return 'Not mentioned';
    return clear.label === 'confirmed' && clear.ruledOut
      ? `${q(clear)} rules out ${clear.topic}, but doesn’t say what to include`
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
    case 'changed': return `${q(f)} was taken back in the next sentence`;
    case 'unread': return `${q(f)} isn’t clear enough to settle this`;
    case 'incomplete': return `${q(f)} doesn’t say who will provide it`;
  }
}

export const PART_OF = (topic: string) => `You mentioned ${topic}. Should that be part of this project?`;

function ask(d: DecisionState): string {
  const base = DECISIONS.find((x) => x.id === d.id)!.question;
  const f = unclearIn(d)[0];
  if (d.open) return d.open === 'text' ? 'Who will write the text?' : 'Who will provide the photos?';
  if (!f || f.label !== 'unclear') return base;
  if (f.reason === 'conflict') {
    const quotes = [...new Set(unclearIn(d).filter((x) => x.label === 'unclear' && x.reason === 'conflict').map(q))];
    return `You mentioned both ${quotes.join(' and ')}. Which one is right?`;
  }
  switch (d.id) {
    case 'branding': return f.reason === 'vague' ? `Can you share two or three sites that feel ${q(f)} to you?` : base;
    case 'features': return f.topic === 'features' ? base : PART_OF(f.topic);
    case 'deadline': return f.reason === 'other-subject' || f.reason === 'unread' ? base : `You said ${q(f)}. What exact date does it need to be live?`;
    case 'budget': return f.reason === 'approximate' ? `You said ${q(f)}. What is the most you want to spend?` : base;
    case 'scope': return f.reason === 'question' || f.reason === 'unread' ? base : `You said ${q(f)}. Which pages do you need?`;
    default: return base;
  }
}

// Scope, deadline, content and budget first: nothing can be planned without them.
const FIRST: DecisionId[] = ['scope', 'deadline', 'content', 'budget', 'features'];
const THEN: DecisionId[] = ['branding', 'hosting', 'finished', 'devices', 'services', 'upkeep', 'languages', 'accessibility'];
export const MAX_QUESTIONS = 8;

export const filledIn = (edits: Edits, id: DecisionId) => !!edits[id]?.trim();

/** The question that would settle one open decision. */
export function questionFor(d: DecisionState): Question {
  const f = unclearIn(d)[0];
  const text = ask(d);
  const about = d.open ? `the ${d.open}` : d.id === 'features' && f && f.topic !== 'features' ? f.topic : undefined;
  return {
    decision: d.id, text, why: explain(d),
    ...(about && { about }),
    ...(about && text === PART_OF(about) && { yesNo: true }),
  };
}

/** Replies to follow-up questions, written down by the user. */
export type Notes = Record<string, string>;
export type Asked = ({ kind: 'decision' } & Question) | ({ kind: 'extra'; why: string } & FollowUp);

/** Every open question, most important first. */
export function openQuestions(a: Analysis, edits: Edits, notes: Notes = {}): Asked[] {
  const open = (ids: DecisionId[]): Asked[] =>
    ids
      .map((id) => a.decisions.find((d) => d.id === id)!)
      .filter((d) => (d.label === 'unclear' || d.label === 'missing') && !filledIn(edits, d.id))
      .map((d) => ({ kind: 'decision', ...questionFor(d) }));
  const extra = followUps(a)
    .filter((f) => !notes[f.id])
    .map((f): Asked => ({ kind: 'extra', ...f, why: `Because they asked for ${f.topic}` }));
  return [...open(FIRST), ...extra, ...open(THEN)];
}

export const questions = (a: Analysis, edits: Edits, notes: Notes = {}) => openQuestions(a, edits, notes).slice(0, MAX_QUESTIONS);

export type Counts = { confirmed: number; unclear: number; missing: number; edited: number; picked: number };

export function count(a: Analysis, edits: Edits): Counts {
  const c: Counts = { confirmed: 0, unclear: 0, missing: 0, edited: 0, picked: 0 };
  for (const d of a.decisions) c[filledIn(edits, d.id) ? 'edited' : d.label]++;
  return c;
}

export const clippings = (d: DecisionState) => d.findings.filter((f) => f.label === 'confirmed' && !f.ruledOut && !f.partial);
const current = (a: Analysis) => a.decisions.flatMap((d) => d.findings);
export const ruledOut = (a: Analysis) => current(a).filter((f) => f.label === 'confirmed' && f.ruledOut);
export const checklist = (a: Analysis) =>
  current(a)
    .filter((f) => f.label === 'confirmed' && !f.ruledOut)
    .sort((x, y) => Number(!!askedFor(a, x)) - Number(!!askedFor(a, y)) || x.evidence.start - y.evidence.start);

/** The question a quote answers, or undefined when it comes from the message itself. */
export const askedFor = (a: Analysis, f: Finding) => a.answers.find((x) => `answer-${x.id}` === f.evidence.sourceId)?.question;

/** Sentences no finding points to, so nothing the client wrote disappears quietly. */
export const unusedSentences = (a: Analysis) => a.sentences.filter((s) => !s.used).map((s) => a.source.text.slice(s.start, s.end));

/** Things the client tapped Later or No for. */
export const putOff = (a: Analysis) => a.picks.filter((p) => !isIn(p));
export const pickedIn = (a: Analysis) => a.picks.filter(isIn);

export type Quote = { text: string; asked?: string };
export type BriefLine = { id: DecisionId; name: string } & (
  | { from: 'client'; quotes: Quote[]; picks: Pick[] }
  | { from: 'you'; text: string }
  | { from: 'open'; note: string }
);

export function brief(a: Analysis, edits: Edits): BriefLine[] {
  return a.decisions.map((d) => {
    const head = { id: d.id, name: d.name };
    if (filledIn(edits, d.id)) return { ...head, from: 'you', text: edits[d.id]!.trim() };
    if (d.label === 'confirmed' || d.label === 'picked') {
      return { ...head, from: 'client', picks: d.picks.filter(isIn), quotes: clippings(d).map((f) => ({ text: f.evidence.quote, asked: askedFor(a, f) })) };
    }
    return { ...head, from: 'open', note: explain(d) };
  });
}

export const extras = (a: Analysis, notes: Notes) => followUps(a).filter((f) => notes[f.id]).map((f) => ({ ...f, note: notes[f.id]! }));
/** Follow-up replies that came back through the client's page rather than the user's notes. */
export type FromClient = string[];

export function briefText(a: Analysis, edits: Edits, markdown: boolean, notes: Notes = {}, fromClient: FromClient = []): string {
  // Pasted text can contain Markdown or HTML of its own; it must come out as the client typed it.
  const safe = (s: string) => (markdown ? s.replace(/\s+/g, ' ').replace(/[\\`*_[\]<>#|]/g, '\\$&') : s);
  const from = (x: Quote) => `“${safe(x.text)}” (${x.asked ? `answer to “${safe(x.asked)}”` : 'from the client'})`;
  const bullet = markdown ? '- ' : '';
  const heading = (s: string) => (markdown ? `\n## ${s}\n` : `\n${s}`);
  const lines = brief(a, edits).map((l) => {
    const name = markdown ? `- **${l.name}:**` : `${l.name}:`;
    if (l.from === 'client') return `${name} ${[...l.quotes.map(from), ...l.picks.map((p) => `${pickText(p)} (picked by client)`)].join(', ')}`;
    if (l.from === 'you') return `${name} ${safe(l.text)} (added by us)`;
    return `${name} To be confirmed (${safe(l.note)})`;
  });
  const more = extras(a, notes).map((x) => `${bullet}${x.text} ${safe(x.note)} (${fromClient.includes(x.id) ? 'typed by client' : 'added by us'})`);
  const out = ruledOut(a).map((f) => `${bullet}${from({ text: f.evidence.quote, asked: askedFor(a, f) })}`);
  out.push(...putOff(a).map((p) => `${bullet}${pickText(p)} (picked by client: ${p.choice === 'no' ? 'no' : 'not in this project for now'})`));
  return [
    markdown ? '# Website brief' : 'Website brief', '', ...lines,
    ...(more.length ? [heading('More details'), ...more] : []),
    ...(out.length ? [heading('Not included'), ...out] : []),
  ].join('\n');
}
