import { z } from 'zod';
import { openQuestions, PART_OF, type Asked, type Edits, type Notes } from './engine/outputs';
import { CHOICES, choiceName, isStyle } from './engine/picks';
import { DECISIONS, type Analysis, type DecisionId } from './engine/types';

z.config({ jitless: true });

/** One question as the client sees it. `extra` marks a follow-up, which isn't one of the 13 decisions. */
export type TapQuestion = { kind: 'style' | 'feature' | 'text'; text: string; decision?: DecisionId; extra?: string; about?: string };
export type Link = { tag: string; questions: TapQuestion[] };
export type Reply = { tag: string; code: string; values: { index: number; value: string }[] };

export const MAX_ANSWER = 300;
const MAX_TEXT = 400;
export const MAX_TAPS = 8;

/** Not security, only a way to notice a code that was cut short or mistyped. */
export function hash(s: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (const ch of new TextEncoder().encode(s)) {
    a = Math.imul(a ^ ch, 2654435761);
    b = Math.imul(b ^ ch, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return ((b >>> 0) * 0x100000 + (a >>> 12)).toString(36).padStart(10, '0').slice(-8);
}

export const encode = (data: unknown) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(data)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const decode = (s: string): unknown =>
  JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));

/** Everything still open, in order, with one question for each undecided feature. */
export function tapQuestions(a: Analysis, edits: Edits, notes: Notes): TapQuestion[] {
  return openQuestions(a, edits, notes).flatMap((q: Asked): TapQuestion[] => {
    if (q.kind === 'extra') return [{ kind: 'text', extra: q.id, text: q.text }];
    const d = a.decisions.find((x) => x.id === q.decision)!;
    const unclear = d.findings.filter((f) => f.label === 'unclear');
    if (d.id === 'features') {
      const topics = [...new Set(unclear.filter((f) => f.topic !== 'features').map((f) => f.topic))];
      if (topics.length) return topics.map((about) => ({ kind: 'feature', decision: d.id, about, text: PART_OF(about) }));
    }
    const vague = d.id === 'branding' && unclear.find((f) => f.label === 'unclear' && f.reason === 'vague');
    if (vague) return [{ kind: 'style', decision: d.id, about: vague.evidence.quote, text: styleQuestion(vague.evidence.quote) }];
    return [{ kind: 'text', decision: d.id, text: q.text, ...(q.about && { about: q.about }) }];
  });
}
const styleQuestion = (quote: string) => `You said “${quote}”. Which of these feels closest?`;

const Text = z.string().min(1).max(MAX_TEXT);
const Row = z.union([
  z.tuple([z.literal('s'), Text]),
  z.tuple([z.literal('f'), Text]),
  z.tuple([z.literal('x'), z.string().regex(/^[a-z]+-\d$/), Text]),
  z.tuple([z.literal('t'), z.int().min(0).max(DECISIONS.length - 1), z.union([z.literal(0), Text]), z.string().max(80)]),
]);
const Rows = z.array(Row).min(1).max(20);

const pack = (q: TapQuestion): z.infer<typeof Row> => {
  if (q.kind === 'style') return ['s', q.about!];
  if (q.kind === 'feature') return ['f', q.about!];
  if (q.extra) return ['x', q.extra, q.text];
  const i = DECISIONS.findIndex((d) => d.id === q.decision);
  // The usual wording doesn't need sending, which keeps the QR code easy to scan.
  return ['t', i, DECISIONS[i]!.question === q.text ? 0 : q.text, q.about ?? ''];
};
const unpack = (r: z.infer<typeof Row>): TapQuestion => {
  switch (r[0]) {
    case 's': return { kind: 'style', decision: 'branding', about: r[1], text: styleQuestion(r[1]) };
    case 'f': return { kind: 'feature', decision: 'features', about: r[1], text: PART_OF(r[1]) };
    case 'x': return { kind: 'text', extra: r[1], text: r[2] };
    case 't': return { kind: 'text', decision: DECISIONS[r[1]]!.id, text: r[2] || DECISIONS[r[1]]!.question, ...(r[3] && { about: r[3] }) };
  }
};

/** The tag ties replies to one brief and one set of questions. */
export const linkFor = (briefId: string, questions: TapQuestion[]): Link => ({ tag: hash(briefId + JSON.stringify(questions.map(pack))), questions });
export function linkHash(l: Link): string {
  const body = `1.${l.tag}.${encode(l.questions.map(pack))}`;
  return `#ask=${body}.${hash(body)}`;
}

export type Opened<T> = { ok: true; value: T } | { ok: false; problem: 'none' | 'damaged' | 'newer' };

export function readLink(fragment: string): Opened<Link> {
  if (!fragment.startsWith('#ask=')) return { ok: false, problem: 'none' };
  const m = fragment.slice(5).match(/^(\d+)\.([a-z0-9]{8})\.([\w-]+)\.([a-z0-9]{8})$/);
  if (m && m[1] !== '1') return { ok: false, problem: 'newer' };
  if (!m || hash(m[0].slice(0, -9)) !== m[4]) return { ok: false, problem: 'damaged' };
  try {
    return { ok: true, value: { tag: m[2]!, questions: Rows.parse(decode(m[3]!)).map(unpack) } };
  } catch {
    return { ok: false, problem: 'damaged' };
  }
}

const Values = z.array(z.tuple([z.int().min(0).max(19), z.string().trim().min(1).max(MAX_ANSWER)])).min(1).max(20);

/** What the client sends: answers a person can read, then one line for BriefReady. */
export function replyText(l: Link, answers: Record<number, string>): string {
  const given = l.questions.flatMap((q, index) => (answers[index]?.trim() ? [{ q, index, value: answers[index]!.trim() }] : []));
  const lines = given.map(({ q, value }, i) => `${i + 1}. ${q.text}\n${q.kind === 'text' ? value : choiceName(value as never)}`);
  const body = `BR1.${l.tag}.${encode(given.map((g) => [g.index, g.value]))}`;
  return `My answers about the website:\n\n${lines.join('\n\n')}\n\nPlease keep this line, it fills in the answers:\n${body}.${hash(body)}`;
}

export function readReply(pasted: string): Opened<Reply> {
  const codes = [...pasted.matchAll(/\bBR(\d+)\.([a-z0-9]{8})\.([\w-]+)\.([a-z0-9]{8})(?![\w-])/g)];
  const m = codes.at(-1);
  if (!m) return { ok: false, problem: /\bBR\d+\./.test(pasted) ? 'damaged' : 'none' };
  if (m[1] !== '1') return { ok: false, problem: 'newer' };
  if (hash(m[0].slice(0, -9)) !== m[4]) return { ok: false, problem: 'damaged' };
  try {
    const values = Values.parse(decode(m[3]!)).map(([index, value]) => ({ index, value }));
    if (new Set(values.map((v) => v.index)).size !== values.length) return { ok: false, problem: 'damaged' };
    return { ok: true, value: { tag: m[2]!, code: m[0], values } };
  } catch {
    return { ok: false, problem: 'damaged' };
  }
}

/** A tapped value has to be one of the options that question offered. */
export function validValue(q: TapQuestion, value: string): boolean {
  if (q.kind === 'text') return true;
  if (!(CHOICES as readonly string[]).includes(value)) return false;
  return (q.kind === 'style') === isStyle(value);
}

export const sameQuestion = (a: TapQuestion, b: TapQuestion) =>
  a.kind === b.kind && a.extra === b.extra && a.decision === b.decision && (a.kind === 'style' || a.about === b.about);
