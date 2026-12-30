import { describe, expect, it } from 'vitest';
import { keepExact } from '../src/ai';
import { analyse } from '../src/engine/analyse';
import { SAMPLES } from '../src/engine/samples';
import { checkReply, replyAction } from '../src/incoming';
import { EMPTY, reduce, type Session } from '../src/session';
import { linkFor, replyText, tapQuestions } from '../src/share';

const open = (s: Session) => tapQuestions(analyse(s.message!, s.answers, s.picks), s.edits, s.notes);
const read = reduce(EMPTY, { type: 'read', text: SAMPLES[0]!.text });
const link = linkFor('a', open(read));
const sent = reduce(read, { type: 'sent', tag: link.tag, questions: link.questions });
const reply = replyText(link, { 0: 'maybe Meera', 2: 'now', 3: 'airy' });

describe('adding a reply', () => {
  const checked = checkReply(reply, sent, open(sent), []);
  if (!checked.ok) throw new Error(checked.message);
  const after = reduce(sent, replyAction(checked.code, checked.items));

  it('keeps taps apart from typed answers, which still have to be clear', () => {
    expect(after.picks.map((p) => [p.about, p.choice])).toEqual([['a blog', 'now'], ['modern', 'airy']]);
    expect(analyse(after.message!, after.answers, after.picks).decisions.filter((d) => d.label === 'picked').map((d) => d.id)).toEqual(['features', 'branding']);
    expect(analyse(after.message!, after.answers, after.picks).decisions.find((d) => d.id === 'content')!.label).toBe('unclear');
  });
  it('skips what has been settled since, and refuses a reply with nothing new', () => {
    const edited = reduce(sent, { type: 'edit', id: 'branding', text: 'Blue' });
    const again = checkReply(reply, edited, open(edited), []);
    expect(again.ok && again.items.map((i) => i.settled)).toEqual([false, false, true]);
    const taps = replyText(link, { 2: 'now' });
    const once = checkReply(taps, sent, open(sent), []);
    const done = reduce(sent, replyAction(once.ok ? once.code : '', once.ok ? once.items : []));
    expect(checkReply(taps, done, open(done), [])).toMatchObject({ ok: false, message: 'You’ve already added this reply.' });
    expect(checkReply(replyText(link, { 2: 'no' }), done, open(done), [])).toMatchObject({ message: expect.stringContaining('out of date') });
  });
  it('names the brief a stray reply belongs to', () => {
    expect(checkReply(reply, read, open(read), [{ id: 'z', title: 'Bakery', session: sent }])).toMatchObject({ ok: false, brief: 'z', message: expect.stringContaining('Bakery') });
    expect(checkReply(reply, read, open(read), [])).toMatchObject({ message: expect.stringContaining('any brief') });
  });
  it('refuses a value the question never offered', () => {
    expect(checkReply(replyText(link, { 2: 'now' }).length ? replyText({ ...link, questions: link.questions.map((q) => ({ ...q, kind: 'text' as const })) }, { 2: 'yes to all' }) : '', sent, open(sent), [])).toMatchObject({ ok: false });
  });
});

describe('AI suggestions', () => {
  const said = ['Our gran drew the logo in 1962.', 'Hello!'];
  it('keep only exact quotes', () => {
    const raw = JSON.stringify([
      { quote: 'drew the logo', decision: 'branding' }, { quote: 'drew the logo', decision: 'content' }, { quote: 'needs a shop', decision: 'features' }, { quote: ' ', decision: 'scope' },
    ]);
    expect(keepExact(raw, said)).toEqual([{ quote: 'drew the logo', decision: 'branding' }]);
  });
  it('are dropped when the answer has the wrong shape', () => {
    for (const raw of ['', 'sure!', '{}', '[{"quote":"Hello!","decision":"admin"}]', '[1]']) expect(keepExact(raw, said)).toEqual([]);
  });
});
