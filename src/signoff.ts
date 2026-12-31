import { z } from 'zod';
import { askedFor, brief, extras, putOff, ruledOut, type Edits, type Notes } from './engine/outputs';
import { pickText } from './engine/picks';
import { DECISIONS, type Analysis } from './engine/types';
import { decode, encode, hash, type Opened } from './share';

const T = z.string().min(1).max(2000);
const Shape = z.object({
  /** Which decision, and what is behind it: their quotes, their taps, or our own words. */
  rows: z.array(z.tuple([z.int().min(0).max(DECISIONS.length - 1), z.array(T).max(40), z.array(T).max(40), z.union([z.literal(0), T])])).max(DECISIONS.length),
  more: z.array(z.tuple([T, T, z.union([z.literal(0), z.literal(1)])])).max(40),
  out: z.array(z.tuple([T, z.union([z.literal(0), z.literal(1)])])).max(60),
});
/** The brief as the client sees it. Anything not listed is still to be decided. */
export type Sheet = z.infer<typeof Shape>;

export function sheetOf(a: Analysis, edits: Edits, notes: Notes, fromClient: string[]): Sheet {
  return {
    rows: brief(a, edits).flatMap((l): Sheet['rows'] => {
      const i = DECISIONS.findIndex((d) => d.id === l.id);
      if (l.from === 'open') return [];
      return [l.from === 'you' ? [i, [], [], l.text] : [i, l.quotes.map((x) => x.text), l.picks.map(pickText), 0]];
    }),
    more: extras(a, notes).map((x) => [x.text, x.note, fromClient.includes(x.id) ? 1 : 0]),
    out: [
      ...ruledOut(a).map((f): [string, 0 | 1] => [askedFor(a, f) ? `${f.topic}: ${f.evidence.quote}` : f.evidence.quote, 1]),
      ...putOff(a).map((p): [string, 0 | 1] => [`${pickText(p)}: ${p.choice}`, 0]),
    ],
  };
}

export const sheetTag = (briefId: string, s: Sheet) => hash(briefId + JSON.stringify(s));

/** Long links break in some chat apps, so past this point it's better to send the text. */
const LONGEST = 6000;
export function sheetHash(briefId: string, s: Sheet): string | null {
  if (!Shape.safeParse(s).success) return null;
  const body = `1.${sheetTag(briefId, s)}.${encode(s)}`;
  return body.length > LONGEST ? null : `#brief=${body}.${hash(body)}`;
}

export function readSheet(fragment: string): Opened<{ tag: string; sheet: Sheet }> {
  const m = fragment.replace(/^#brief=/, '').match(/^(\d+)\.([a-z0-9]{8})\.([\w-]+)\.([a-z0-9]{8})$/);
  if (m && m[1] !== '1') return { ok: false, problem: 'newer' };
  if (!m || hash(m[0].slice(0, -9)) !== m[4]) return { ok: false, problem: 'damaged' };
  try {
    return { ok: true, value: { tag: m[2]!, sheet: Shape.parse(decode(m[3]!)) } };
  } catch {
    return { ok: false, problem: 'damaged' };
  }
}

export function approvalText(tag: string): string {
  const body = `OK1.${tag}`;
  return `I’ve read the website brief and it’s right.\n\nPlease keep this line, it marks the brief as approved:\n${body}.${hash(body)}`;
}
export const changeRequest = (text: string) => `I’ve read the website brief and something needs to change:\n\n${text.trim()}`;

export type Approval = { ok: true; tag: string } | { ok: false; message: string };
export function checkApproval(pasted: string, current: string, shared: string[]): Approval {
  const no = (message: string): Approval => ({ ok: false, message });
  const m = [...pasted.matchAll(/\bOK1\.([a-z0-9]{8})\.([a-z0-9]{8})(?![\w-])/g)].at(-1);
  if (!m) return no(/\bOK\d+\./.test(pasted) ? 'Part of the approval code is missing or changed. Ask them to send it again.' : 'There’s no approval code in this text. Paste their whole message, including the last line.');
  if (hash(m[0].slice(0, -9)) !== m[2]) return no('Part of the approval code is missing or changed. Ask them to send it again.');
  if (m[1] === current) return { ok: true, tag: current };
  return no(shared.includes(m[1]!) ? 'They approved an earlier version. The brief has changed since, so send them the new link.' : 'This approval is for another brief.');
}
