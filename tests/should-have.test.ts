import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { analyse } from '../src/engine/analyse';
import { followUps } from '../src/engine/followUps';
import { compose, FORMATS } from '../src/engine/messages';
import { brief, briefText, checklist, questionFor, questions, ruledOut, unusedSentences } from '../src/engine/outputs';
import { SAMPLES } from '../src/engine/samples';
import type { Analysis, Answer, DecisionId } from '../src/engine/types';
import { CLEAR, CLEAR_EXTRA, KNOWN_MISSES, MISLEADING, MISLEADING_EXTRA } from './phrases';

const wanted = (t: string) => analyse(t).findings.filter((f) => f.decision === 'features' && f.label === 'confirmed' && !f.ruledOut);
const get = (a: Analysis, id: DecisionId) => a.decisions.find((d) => d.id === id)!;

/** Answers the app's own question, as the screen does. */
function reply(message: string, ...replies: [DecisionId, string][]): Analysis {
  const answers: Answer[] = [];
  for (const [id, text] of replies) {
    const { why: _, text: question, ...q } = questionFor(get(analyse(message, answers), id));
    answers.push({ ...q, id: String(answers.length + 1), question, text });
  }
  return analyse(message, answers);
}
const after = (id: DecisionId, text: string, message = 'We need a website.') => get(reply(message, [id, text]), id);

describe('quotes that are accurate but misleading', () => {
  it('has 40 misleading and 20 clear phrases', () => expect([new Set(MISLEADING).size, new Set(CLEAR).size]).toEqual([40, 20]));
  it('confirms none of the misleading ones', () => expect(MISLEADING.filter((p) => wanted(p).length > 0)).toEqual([]));
  it('confirms at least 18 of the clear ones', () => {
    const missed = CLEAR.filter((p) => wanted(p).length === 0);
    expect(missed.length, `missed: ${missed.join(' | ')}`).toBeLessThanOrEqual(2);
  });
  it('holds up on phrases written afterwards', () => {
    expect(MISLEADING_EXTRA.filter((p) => wanted(p).length > 0)).toEqual([]);
    expect(CLEAR_EXTRA.filter((p) => wanted(p).length === 0)).toEqual([]);
  });
  it('still gets these wrong, as the README says', () => expect(KNOWN_MISSES.filter((p) => wanted(p).length > 0)).toEqual(KNOWN_MISSES));
  it('leaves an ordinary next sentence alone', () => {
    expect(wanted('We need a blog. Let me know if that works for you.')).toHaveLength(1);
    expect(wanted('We need a blog. Not sure what you charge.')).toHaveLength(1);
  });
});

describe('every sentence is accounted for', () => {
  const once = (text: string) => {
    const a = analyse(text);
    let covered = 0;
    let last = 0;
    for (const s of a.sentences) {
      expect(s.start).toBeGreaterThanOrEqual(last);
      expect(text.slice(last, s.start).trim()).toBe('');
      expect(a.findings.some((f) => f.evidence.start < s.end && s.start < f.evidence.end)).toBe(s.used);
      last = s.end;
      covered++;
    }
    expect(text.slice(last).trim()).toBe('');
    expect(unusedSentences(a).length + a.sentences.filter((s) => s.used).length).toBe(covered);
  };
  it.each(SAMPLES.map((s) => [s.name, s.text]))('%s', (_, text) => once(text));
  it('1,000 random messages', () => {
    const bit = fc.constantFrom('We need a blog. ', 'Hello there! ', 'Our gran started it in 1962. ', '\n', 'maybe ', '5 pages ', '?', '😀 ', 'by 15 January. ', 'Thanks');
    fc.assert(fc.property(fc.oneof(fc.string({ unit: 'binary' }), fc.array(bit, { maxLength: 30 }).map((b) => b.join(''))), once), { numRuns: 1000 });
  });
  it('lists what it did not use', () => {
    expect(unusedSentences(analyse('We need a blog. Our gran started the bakery in 1962.'))).toEqual(['Our gran started the bakery in 1962.']);
  });
});

describe('the client’s answers', () => {
  it.each([
    ['deadline', '15 January'], ['deadline', 'It has to be live by 3 March'], ['budget', '₹40,000'], ['budget', '40,000'], ['scope', 'Home, menu and contact'],
    ['scope', '5'], ['hosting', 'Yes'], ['hosting', 'No, we don’t'], ['services', 'No'], ['languages', 'English and Hindi'], ['devices', 'Mostly phones'],
    ['branding', 'https://www.example.com/shop and other.in'], ['content', 'We will send everything'], ['upkeep', 'My sister will do it'], ['accessibility', 'WCAG 2.2 AA'],
    ['finished', 'When all five pages are live'], ['features', 'People should be able to book online'],
  ] as [DecisionId, string][])('%s is settled by: %s', (id, text) => expect(after(id, text)).toMatchObject({ label: 'confirmed' }));
  it.each([
    ['deadline', 'maybe in March'], ['deadline', 'next Friday'], ['deadline', '15 January. Not sure though.'], ['budget', 'not much'], ['budget', 'What do you charge?'],
    ['content', 'ok thanks'], ['scope', 'Maybe 5'], ['hosting', 'Yes, I think'], ['services', 'Yes'], ['finished', 'When we’re happy'], ['languages', 'Necesitamos todo en español por favor'],
    ['deadline', 'I’ll get back to you'], ['content', 'Thanks'], ['budget', '40,000 or 50,000'],
  ] as [DecisionId, string][])('%s stays open after: %s', (id, text) => expect(after(id, text).label).toBe('unclear'));

  const bakery = SAMPLES[0]!.text;
  it('"yes" adds the blog and "no" rules it out', () => {
    expect(get(reply(bakery, ['features', 'Yes']), 'features').label).toBe('confirmed');
    const no = reply(bakery, ['features', 'No']);
    expect(ruledOut(no).map((f) => f.topic)).toEqual(['a blog']);
    expect(get(no, 'features').label).toBe('missing');
    expect(questionFor(get(no, 'features')).text).toBe('What should visitors be able to do on the site?');
    expect(get(reply(bakery, ['features', 'No'], ['features', 'Order online']), 'features').label).toBe('confirmed');
  });
  it('an answer about one feature leaves the others open', () => {
    const a = reply('Maybe a blog. Maybe a gallery.', ['features', 'Yes']);
    expect(get(a, 'features').label).toBe('unclear');
    expect(questionFor(get(a, 'features')).about).toBe('a photo gallery');
  });
  it('settles a contradiction, and a later answer replaces a vague one', () => {
    expect(get(reply('5 pages. No, 8 pages.', ['scope', '8 pages']), 'scope')).toMatchObject({ label: 'confirmed', replaced: [{}, {}] });
    expect(get(reply(bakery, ['budget', 'not much'], ['budget', '$500']), 'budget').label).toBe('confirmed');
  });
  it('shows which answer settled it, keeps the message as it was, and quotes exactly', () => {
    const a = reply(bakery, ['budget', 'Up to $500 please']);
    expect(brief(a, {}).find((l) => l.id === 'budget')).toMatchObject({ from: 'client', quotes: [{ text: 'Up to $500', asked: 'What budget have you set aside for this?' }] });
    expect(briefText(a, {}, false)).toContain('Budget: “Up to $500” (answer to “What budget have you set aside for this?”)');
    expect(a.findings).toEqual(analyse(bakery).findings);
    expect(checklist(a)).toHaveLength(4);
  });
  it('never confirms a quote that isn’t in the answer, whatever is typed', () => {
    const ids = analyse('').decisions.map((d) => d.id);
    fc.assert(fc.property(fc.constantFrom(...ids), fc.oneof(fc.string({ unit: 'binary' }), fc.constantFrom('Yes', 'no 5', '15 January maybe', '$5 <b>')), (id, text) => {
      for (const f of after(id, text).findings) if (f.evidence.sourceId !== 'message') expect(text.slice(f.evidence.start, f.evidence.end)).toBe(f.evidence.quote);
    }), { numRuns: 500 });
  });
});

describe('follow-up questions', () => {
  const ids = (t: string) => [...new Set(followUps(analyse(t)).map((f) => f.id.split('-')[0]))];
  it('fit what the client asked for', () => {
    expect(ids('We need an online shop')).toEqual(['shop']);
    expect(ids('We need logins and a contact form')).toEqual(['logins', 'form']);
    expect(ids('in English and Hindi')).toEqual(['languages']);
    expect(ids('in English')).toEqual([]);
  });
  it('wait until the client has decided', () => {
    expect(ids('Maybe an online shop')).toEqual([]);
    expect(ids('No blog')).toEqual([]);
    expect(questions(analyse('Maybe an online shop'), {})[1]!.text).toBe('You mentioned an online shop. Should that be part of this project?');
  });
  it('come after the essentials and stay within eight', () => {
    const qs = questions(analyse('We need an online shop and bookings'), {});
    expect(qs).toHaveLength(8);
    expect(qs.slice(0, 4).map((q) => q.kind === 'decision' && q.decision)).toEqual(['scope', 'deadline', 'content', 'budget']);
    expect(qs[4]!.kind).toBe('extra');
  });
});

it('formats change only the words around the questions, and promise nothing', () => {
  const qs = ['Which pages do you need?', 'When does it need to be live?'];
  for (const f of FORMATS) {
    const text = compose(qs, f);
    expect(text).toContain('1. Which pages do you need?\n2. When does it need to be live?');
    expect(text.replace(/^\d\. .*$/gm, '')).not.toMatch(/\d|[$£€₹]|price|cost|quote|promise|guarantee|will be/i);
  }
  expect(compose(qs, 'list').startsWith('1.')).toBe(true);
});
