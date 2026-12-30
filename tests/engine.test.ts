import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { analyse } from '../src/engine/analyse';
import { quoteMatches } from '../src/engine/finalCheck';
import { brief, briefText, checklist, count, questions, ruledOut } from '../src/engine/outputs';
import { SAMPLES } from '../src/engine/samples';
import type { DecisionId } from '../src/engine/types';

const state = (text: string, id: DecisionId) => analyse(text).decisions.find((d) => d.id === id)!;
const label = (text: string, id: DecisionId) => state(text, id).label;
const quotes = (text: string, id: DecisionId) => state(text, id).findings.map((f) => f.evidence.quote);

describe('the bakery message from the plan', () => {
  const a = analyse(SAMPLES[0]!.text);
  it('gives 2 confirmed, 3 unclear, 8 missing', () => {
    expect(count(a, {})).toEqual({ confirmed: 2, unclear: 3, missing: 8, edited: 0, picked: 0 });
  });
  it('quotes the client exactly', () => {
    expect(a.findings.map((f) => [f.label, f.evidence.quote])).toEqual([
      ['confirmed', '5-page website'],
      ['unclear', 'modern'],
      ['confirmed', 'Priya will send the photos'],
      ['unclear', 'Maybe a blog later'],
      ['confirmed', 'by 15 January'],
    ]);
  });
  it('asks about content, budget, features and branding first', () => {
    expect(questions(a, {}).slice(0, 4).map((q) => q.kind === 'decision' && q.decision)).toEqual(['content', 'budget', 'features', 'branding']);
  });
  it('keeps the blog off the checklist', () => {
    expect(checklist(a).map((f) => f.evidence.quote)).toEqual(['5-page website', 'Priya will send the photos', 'by 15 January']);
  });
});

describe('samples', () => {
  it('reads one short line without inventing anything', () => {
    const a = analyse(SAMPLES[1]!.text);
    expect(count(a, {})).toEqual({ confirmed: 0, unclear: 2, missing: 11, edited: 0, picked: 0 });
    expect(checklist(a).map((f) => f.evidence.quote)).toEqual(['website']);
  });
  it('reads the yoga studio', () => {
    const a = analyse(SAMPLES[2]!.text);
    const by = Object.fromEntries(a.decisions.map((d) => [d.id, d.label]));
    expect(by).toMatchObject({
      scope: 'confirmed', features: 'confirmed', content: 'unclear', deadline: 'confirmed',
      budget: 'confirmed', hosting: 'confirmed', devices: 'confirmed', branding: 'missing',
    });
    expect(ruledOut(a).map((f) => f.topic)).toEqual(['a blog']);
    expect(ruledOut(a).map((f) => f.evidence.quote)).toEqual(['No blog']);
  });
  it('reads the furniture maker', () => {
    const a = analyse(SAMPLES[3]!.text);
    expect(count(a, {})).toMatchObject({ confirmed: 0, unclear: 5 });
  });
});

describe('features: wanted, doubted or refused', () => {
  it.each([
    'We need a blog', 'Please add a blog.', 'We want a gallery and a blog', "Don't forget the blog", 'Can you build a site with a blog?',
    'We need a blog, maybe a gallery',
  ])('confirms: %s', (t) => {
    const f = analyse(t).findings.find((x) => x.topic === 'a blog')!;
    expect(f).toMatchObject({ label: 'confirmed' });
    expect(f).not.toHaveProperty('ruledOut');
  });
  it.each(['No blog', "We don't need a blog.", 'Skip the blog', 'A blog is not needed', 'We want a gallery but no blog', 'without a blog'])(
    'rules out: %s',
    (t) => expect(analyse(t).findings.find((x) => x.topic === 'a blog')).toMatchObject({ label: 'confirmed', ruledOut: true }),
  );
  it.each([
    'Maybe a blog later', 'A blog would be nice', "A blog would work, but let's see", 'Do you do blogs?', "We're not sure about a blog",
    'No blog for now', 'Our old site had a blog', 'If there is time, a blog', "We couldn't live without a blog", 'A blog, maybe?',
    'Maybe a gallery, a blog', 'We need a blog. Actually, skip the blog.', 'We might want a blog', 'Not sure we need a blog', 'The blog can wait', 'We want a shop, and maybe a blog',
  ])('never confirms: %s', (t) => {
    const found = analyse(t).findings.filter((x) => /blog/i.test(x.evidence.quote));
    expect(found.length).toBeGreaterThan(0);
    for (const f of found) expect(f.label).toBe('unclear');
  });
  it('"no blog" alone does not settle the features', () => expect(label('No blog.', 'features')).toBe('missing'));
  it('a business that is a shop is not an online shop', () => expect(label('I own a shop in Pune.', 'features')).toBe('missing'));
});

describe('dates', () => {
  it.each([
    ['We need it by 15 January', 'confirmed'], ['Must be live by March 3rd', 'confirmed'], ['The deadline is 20 May 2027', 'confirmed'],
    ['No later than 4 June', 'confirmed'], ['Due by 25/12/2027', 'confirmed'], ['Due by 03/04/2027', 'unclear'],
    ['By next Friday', 'unclear'], ['in two weeks', 'unclear'], ['asap please', 'unclear'], ['before March', 'unclear'],
    ['Ideally by 15 January', 'unclear'], ['Priya will send the photos by 15 January', 'unclear'], ['by 5 May. Sorry, by 9 May.', 'unclear'],
    ['We opened on 3 March', 'missing'],
  ])('%s: %s', (t, l) => expect(label(t, 'deadline')).toBe(l));
});

describe('other decisions', () => {
  it.each([
    ['5 pages, then 8 pages', 'scope', 'unclear'], ['5 to 8 pages', 'scope', 'unclear'], ['Five pages please', 'scope', 'confirmed'],
    ['We have a 10-page menu', 'scope', 'missing'], ['a few pages', 'scope', 'unclear'], ['I need a website', 'scope', 'missing'],
    ['Our budget is ₹40,000', 'budget', 'confirmed'], ['We can spend up to $500', 'budget', 'confirmed'], ['Our cakes cost $20', 'budget', 'missing'],
    ['about $500', 'budget', 'unclear'], ['Budget 50k', 'budget', 'confirmed'], ['something cheap', 'budget', 'unclear'], ['No budget yet', 'budget', 'unclear'],
    ["We don't have a domain", 'hosting', 'confirmed'], ['in English and Hindi', 'languages', 'confirmed'],
    ['It should meet WCAG 2.2 AA', 'accessibility', 'confirmed'], ['Connect it to our Instagram', 'services', 'confirmed'],
    ['I found you on Instagram', 'services', 'missing'], ['We will update the site ourselves', 'upkeep', 'confirmed'],
    ['It is done when Asha signs off', 'finished', 'confirmed'], ["We don't have any photos", 'content', 'unclear'],
  ] as [string, DecisionId, string][])('%s: %s %s', (t, id, l) => expect(label(t, id)).toBe(l));
  it('shows the doubt with the detail', () => expect(quotes('We need a site. Maybe a blog later.', 'features')).toEqual(['Maybe a blog later']));
});

it('reads a budget in lakhs whole', () => {
  expect(analyse('Our budget is 1.5 lakh rupees.').findings.map((f) => f.evidence.quote)).toEqual(['1.5 lakh']);
});

describe('content is text and photos', () => {
  it.each([
    ['Priya will send the photos', 'unclear', 'text'], ['Meera will write the text', 'unclear', 'photos'],
    ['We will send all the content', 'confirmed', undefined], ['We will send the text and photos', 'confirmed', undefined],
    ['Priya will send the photos. I will write the text.', 'confirmed', undefined], ['We have the photos ready', 'unclear', 'text'],
  ])('%s: %s', (t, l, open) => {
    expect(state(t, 'content')).toMatchObject({ label: l });
    expect(state(t, 'content').open).toBe(open);
  });
  it('asks only about the missing half, and keeps the clear phrase', () => {
    const a = analyse('Priya will send the photos');
    expect(questions(a, {}).find((q) => q.kind === 'decision' && q.decision === 'content')).toMatchObject({ text: 'Who will write the text?', about: 'the text' });
    expect(checklist(a).map((f) => f.evidence.quote)).toEqual(['Priya will send the photos']);
    expect(a.findings[0]!.label).toBe('confirmed');
  });
});

describe('odd input', () => {
  it('handles empty text', () => expect(count(analyse(''), {}).missing).toBe(13));
  it.each([
    'Necesitamos una página web para nuestra panadería con cinco páginas', 'हमें बेकरी के लिए एक वेबसाइट चाहिए',
    'Mujhe bakery ke liye ek website chahiye 15 January tak', 'Wir brauchen eine Website für unsere Bäckerei mit 5 Seiten',
  ])('does not guess at: %s', (t) => {
    const a = analyse(t);
    expect(a.readable).toBe(false);
    expect(a.findings).toEqual([]);
  });
  it('drops a quote that does not match', () => {
    const source = { id: 'message', text: 'a blog' };
    expect(quoteMatches(source, { sourceId: 'message', start: 2, end: 6, quote: 'shop' })).toBe(false);
    expect(quoteMatches(source, { sourceId: 'other', start: 2, end: 6, quote: 'blog' })).toBe(false);
  });
  it('escapes Markdown in the client’s words', () => {
    const a = analyse('It is done when <b>*everyone*</b> agrees');
    expect(briefText(a, {}, true)).toContain('\\<b\\>\\*everyone\\*\\</b\\>');
  });
});

it('keeps your edits apart from the client’s words', () => {
  const a = analyse(SAMPLES[0]!.text);
  const edits = { hosting: 'Client already owns the domain' };
  expect(count(a, edits)).toEqual({ confirmed: 2, unclear: 3, missing: 7, edited: 1, picked: 0 });
  expect(brief(a, edits).find((l) => l.id === 'hosting')).toMatchObject({ from: 'you' });
  expect(checklist(a)).toHaveLength(3);
  expect(questions(a, edits).some((q) => q.kind === 'decision' && q.decision === 'hosting')).toBe(false);
});

describe('any text at all', () => {
  const bits = fc.constantFrom(
    'maybe ', 'no ', 'a blog', ', ', '. ', '\n', 'by 15 January', '5 pages', 'we need ', '😀', '<b>', 'website ', "don't ", '? ', 'modern ', '₹40,000 ', 'budget ', 'Priya will send the photos', 'é', '\u0000', '$1',
  );
  const message = fc.oneof(fc.string({ unit: 'binary' }), fc.array(bits, { maxLength: 40 }).map((x) => x.join('')));
  it('every quote matches, every decision is counted once, and the result repeats', () => {
    fc.assert(
      fc.property(message, (text) => {
        const a = analyse(text);
        for (const f of a.findings) expect(text.slice(f.evidence.start, f.evidence.end)).toBe(f.evidence.quote);
        const c = count(a, {});
        expect(c.confirmed + c.unclear + c.missing).toBe(13);
        expect(questions(a, {}).length).toBeLessThanOrEqual(8);
        expect(analyse(text)).toEqual(a);
      }),
      { numRuns: 1000 },
    );
  });
});

it.each([
  ['normal prose', SAMPLES.map((s) => s.text).join(' ').repeat(20)],
  ['one endless sentence', 'we need a page and '.repeat(600)],
  ['no spaces', 'a'.repeat(10_000)],
  ['digits', '1,'.repeat(5_000)],
  ['spaces', ' '.repeat(10_000)],
  ['page list', 'home, '.repeat(1_700)],
])('reads 10,000 characters in under 200 ms: %s', (_, text) => {
  const t = text.slice(0, 10_000);
  analyse(t);
  const start = performance.now();
  analyse(t);
  expect(performance.now() - start).toBeLessThan(200);
});
