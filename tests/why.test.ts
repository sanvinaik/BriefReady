import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { analyse, readAnswer } from '../src/engine/analyse';
import { SAMPLES } from '../src/engine/samples';
import { whyLabel } from '../src/engine/why';
import { CLEAR, CLEAR_EXTRA, MISLEADING, MISLEADING_EXTRA } from './phrases';

const first = (t: string) => analyse(t).findings.find((f) => f.decision === 'features')!;

describe('why this label?', () => {
  it.each([
    ['Maybe a blog later', 'doubt', 'Maybe'], ['We need a blog', 'asked', 'need'], ['No blog', 'refused', 'No'], ['Do you do blogs?', 'question', '?'],
    ['Our old site had a blog', 'elsewhere', 'old'], ['My nephew says we need a blog', 'hearsay', 'says'], ['We need a blog. Hmm, scrap that.', 'taken-back', 'Hmm, scrap that.'],
    ['We never wanted a blog', 'mixed-refusal', 'never'], ['A blog would work, but let’s see', 'doubt', 'let’s see'], ['Live chat annoys our customers', 'not-asked', undefined],
    ['Blog, gallery', 'listed', undefined], ['A blog is not needed', 'refused', 'not needed'], ['We need a blog. We don’t need a blog.', 'conflict', 'We don’t need a blog'],
  ])('%s: %s, because of %s', (text, rule, trigger) => {
    const { why } = first(text);
    expect(why.rule).toBe(rule);
    expect(why.trigger?.quote.replace(/^is /, '')).toBe(trigger);
  });
  it('says it in plain words', () => {
    expect(whyLabel(first('Maybe a blog later'))).toBe('“Maybe” shows the client hasn’t decided, so “blog” can’t be confirmed.');
    expect(whyLabel(analyse('Something modern').findings[0]!)).toContain('different things to different people');
    const yes = readAnswer({ id: '1', decision: 'hosting', question: 'x', text: 'Yes' })[0]!.finding;
    expect(whyLabel(yes)).toBe('The client was asked directly and said “Yes”.');
  });
  const honest = (text: string) => {
    for (const f of analyse(text).findings) {
      for (const e of [f.why.detail, f.why.trigger]) if (e) expect(text.slice(e.start, e.end)).toBe(e.quote);
      expect(whyLabel(f)).not.toMatch(/“”|undefined/);
    }
  };
  it('points at real words, for every phrase and any text', () => {
    [...MISLEADING, ...MISLEADING_EXTRA, ...CLEAR, ...CLEAR_EXTRA, ...SAMPLES.map((s) => s.text)].forEach(honest);
    const bit = fc.constantFrom('maybe ', 'no ', 'a blog', ', ', '. ', 'by 15 January ', 'we need ', "don't ", '? ', 'said ', 'old ', '5 pages ', 'actually no', '\n', '😀 ');
    fc.assert(fc.property(fc.array(bit, { maxLength: 25 }).map((b) => b.join('')), honest), { numRuns: 800 });
  });
});
