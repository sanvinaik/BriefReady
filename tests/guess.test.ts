import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { analyse } from '../src/engine/analyse';
import { guessCheck, SAMPLE_DRAFT } from '../src/engine/guess';
import { SAMPLES } from '../src/engine/samples';
import { TARGET, HELD_OUT, type Claim } from './claims';

const check = ([client, draft, claim]: Claim) => {
  const at = draft.indexOf(claim);
  expect(at, `“${claim}” is in “${draft}”`).toBeGreaterThanOrEqual(0);
  return guessCheck(draft, analyse(client)).find((c) => c.start < at + claim.length && at < c.end)?.result ?? 'missed';
};

describe('guess check', () => {
  it('has enough labelled claims, and no overlap between the sets', () => {
    expect(TARGET.length).toBeGreaterThanOrEqual(30);
    const seen = new Set(TARGET.map((c) => c[1]));
    expect(HELD_OUT.filter((c) => seen.has(c[1]))).toEqual([]);
  });
  it.each(TARGET)('%#: %s | %s | %s: %s', (...c) => expect(check(c)).toBe(c[3]));

  it('gets these held-out claims wrong, as the README says', () => {
    expect(HELD_OUT.filter((c) => check(c) !== c[3]).map((c) => c[2])).toEqual([
      'five of your pages', 'orders online', 'photographer', 'blog', 'mid-February', 'log in', 'monthly maintenance',
    ]);
  });

  it('lights up what the sample draft made up', () => {
    const found = guessCheck(SAMPLE_DRAFT, analyse(SAMPLES[0]!.text));
    const by = (r: string) => found.filter((c) => c.result === r).map((c) => c.quote);
    expect(by('none')).toEqual(['fully responsive', 'we will write the text', 'two weeks', '₹45,000', 'three months', 'free support']);
    expect(by('unsure')).toEqual(['blog']);
    expect(by('match')).toEqual(['5-page website', 'Priya will send the photos', '15 January']);
  });

  it('counts answers and taps, and ignores questions', () => {
    const answers = [{ id: '1', decision: 'budget' as const, question: 'Budget?', text: '₹45,000' }];
    const picks = [{ id: '1', decision: 'features' as const, about: 'a blog', question: 'Blog?', choice: 'now' as const }];
    const found = guessCheck(SAMPLE_DRAFT, analyse(SAMPLES[0]!.text, answers, picks));
    expect(found.find((c) => c.quote === '₹45,000')).toMatchObject({ result: 'match', support: { asked: 'Budget?' } });
    expect(found.find((c) => c.quote === 'blog')).toMatchObject({ result: 'match', support: { picked: true } });
    expect(guessCheck('Would you like a blog?', analyse('We need a website.'))).toEqual([]);
  });

  it('always quotes both sides exactly, for any text', () => {
    const bit = fc.constantFrom('a blog ', 'no ', '5 pages ', 'two weeks', ', ', '. ', '₹40,000 ', 'by 15 January ', 'we will write the text ', 'Hindi ', '? ', 'maybe ', '😀', 'Home, About and Menu pages ', 'your domain ');
    const text = fc.array(bit, { maxLength: 20 }).map((b) => b.join(''));
    fc.assert(fc.property(text, text, (client, draft) => {
      let last = 0;
      for (const c of guessCheck(draft, analyse(client))) {
        expect(draft.slice(c.start, c.end)).toBe(c.quote);
        expect(c.start).toBeGreaterThanOrEqual(last);
        last = c.end;
        if (c.result === 'none') expect(c.support).toBeUndefined();
        else expect(client).toContain(c.support!.quote);
      }
    }), { numRuns: 500 });
  });
});
