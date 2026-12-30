import { STYLES, TIMES } from './engine/picks';
import type { Answer, Pick } from './engine/types';
import type { Action, Session } from './session';
import { readReply, sameQuestion, validValue, type TapQuestion } from './share';

export type Incoming = { question: TapQuestion; value: string; settled: boolean };
export type Checked =
  | { ok: true; code: string; items: Incoming[] }
  | { ok: false; message: string; brief?: string };

/** Works out what a pasted reply would change, before anything is changed. */
export function checkReply(pasted: string, session: Session, open: TapQuestion[], others: { id: string; title: string; session: Session }[]): Checked {
  const read = readReply(pasted);
  if (!read.ok) {
    return {
      ok: false,
      message: {
        none: 'There’s no reply code in this text. If they answered in their own words, add each answer below instead.',
        damaged: 'Part of the reply code is missing or changed. Ask them to copy the whole message again.',
        newer: 'This reply was made with a newer version of BriefReady. Reload the page and try again.',
      }[read.problem],
    };
  }
  const { tag, code, values } = read.value;
  const link = session.sent.find((s) => s.tag === tag);
  if (!link) {
    const home = others.find((o) => o.session.sent.some((s) => s.tag === tag));
    return home
      ? { ok: false, message: `This reply belongs to another brief, “${home.title}”.`, brief: home.id }
      : { ok: false, message: 'This reply doesn’t belong to any brief on this device.' };
  }
  const items: Incoming[] = [];
  for (const { index, value } of values) {
    const question = link.questions[index];
    if (!question || !validValue(question, value)) return { ok: false, message: 'This reply doesn’t match the questions you sent, so nothing was added.' };
    items.push({ question, value, settled: !open.some((q) => sameQuestion(q, question)) });
  }
  if (items.every((i) => i.settled)) {
    return {
      ok: false,
      message: session.received.includes(code)
        ? 'You’ve already added this reply.'
        : 'This reply is out of date. Everything in it has been settled since you sent the link.',
    };
  }
  return { ok: true, code, items };
}

export const valueName = (i: Incoming) => (i.question.kind === 'text' ? i.value : [...STYLES, ...TIMES].find((x) => x.id === i.value)!.name);

/** Taps become picks, typed answers go through the same checks as any other answer. */
export function replyAction(code: string, items: Incoming[]): Action {
  const answers: Omit<Answer, 'id'>[] = [];
  const picks: Omit<Pick, 'id'>[] = [];
  const notes: Record<string, string> = {};
  for (const { question: q, value } of items.filter((i) => !i.settled)) {
    if (q.extra) notes[q.extra] = value;
    else if (q.kind === 'text') answers.push({ decision: q.decision!, question: q.text, text: value, ...(q.about && { about: q.about }) });
    else picks.push({ decision: q.decision!, question: q.text, choice: value as Pick['choice'], ...(q.about && { about: q.about }) });
  }
  return { type: 'reply', code, answers, picks, notes };
}
