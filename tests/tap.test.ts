import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { analyse } from '../src/engine/analyse';
import { brief, briefText, count, putOff } from '../src/engine/outputs';
import { picture } from '../src/engine/picture';
import { SAMPLES } from '../src/engine/samples';
import { DECISIONS, type Pick } from '../src/engine/types';
import { EMPTY, readSession, reduce } from '../src/session';
import { linkFor, linkHash, readLink, readReply, replyText, tapQuestions, validValue, MAX_ANSWER } from '../src/share';

const BAKERY = SAMPLES[0]!.text;
const blog = (choice: Pick['choice']): Pick => ({ id: '1', decision: 'features', about: 'a blog', question: 'Blog?', choice });
const look: Pick = { id: '2', decision: 'branding', about: 'modern', question: 'Look?', choice: 'bold' };
const get = (picks: Pick[], id: string) => analyse(BAKERY, [], picks).decisions.find((d) => d.id === id)!;

describe('tapped choices', () => {
  it('are counted on their own, never as confirmed', () => {
    expect(count(analyse(BAKERY, [], [blog('now'), look]), {})).toEqual({ confirmed: 2, picked: 2, unclear: 1, missing: 8, edited: 0 });
    expect(get([blog('now')], 'features')).toMatchObject({ label: 'picked', findings: [] });
  });
  it('never turn into quotes, but keep what the client wrote', () => {
    const d = get([look], 'branding');
    expect(d.replaced.map((f) => f.evidence.quote)).toEqual(['modern']);
    const a = analyse(BAKERY, [], [look, blog('now')]);
    expect(brief(a, {}).find((l) => l.id === 'branding')).toMatchObject({ quotes: [] });
    expect(briefText(a, {}, false)).toContain('Branding: Big and bold (picked by client)');
    expect(briefText(a, {}, false)).not.toMatch(/“(?:Big and bold|a blog)”/);
  });
  it('Later and No leave the site without a blog, and the question about features open', () => {
    for (const c of ['later', 'no'] as const) {
      const a = analyse(BAKERY, [], [blog(c)]);
      expect(a.decisions.find((d) => d.id === 'features')!.label).toBe('missing');
      expect(putOff(a)).toHaveLength(1);
      expect(picture(a, {}).blog).toBeUndefined();
    }
    expect(briefText(analyse(BAKERY, [], [blog('later')]), {}, false)).toContain('a blog (picked by client: not in this project for now)');
  });
});

describe('the link', () => {
  const qs = tapQuestions(analyse(BAKERY), {}, {});
  const link = linkFor('brief-1', qs);
  it('asks with styles for "modern", Now/Later/No for the blog, and text for the rest', () => {
    expect(qs.slice(0, 4).map((q) => [q.kind, q.decision])).toEqual([['text', 'content'], ['text', 'budget'], ['feature', 'features'], ['style', 'branding']]);
  });
  it('comes back unchanged, and never holds the whole message', () => {
    expect(readLink(linkHash(link))).toEqual({ ok: true, value: link });
    expect(JSON.stringify(link)).not.toContain('5-page website');
    expect(JSON.stringify(link)).not.toContain('15 January');
  });
  it('asks once for each undecided feature', () => {
    expect(tapQuestions(analyse('Maybe a blog. Perhaps a gallery.'), {}, {}).filter((q) => q.kind === 'feature').map((q) => q.about)).toEqual(['a blog', 'a photo gallery']);
  });
  it('is refused when damaged, forged or newer', () => {
    const h = linkHash(link);
    expect(readLink('')).toEqual({ ok: false, problem: 'none' });
    expect(readLink(h.slice(0, -4))).toEqual({ ok: false, problem: 'damaged' });
    expect(readLink(h.replace('#ask=1', '#ask=2'))).toEqual({ ok: false, problem: 'newer' });
    fc.assert(fc.property(fc.nat(h.length - 1), fc.constantFrom('A', 'z', '9', '-', '%'), (i, ch) => {
      const broken = h.slice(0, i) + ch + h.slice(i + 1);
      if (broken !== h) expect(readLink(broken).ok).toBe(false);
    }));
    fc.assert(fc.property(fc.string({ unit: 'binary' }), (s) => { expect(readLink(`#ask=${s}`).ok).toBe(false); }));
  });
});

describe('the reply', () => {
  const link = linkFor('brief-1', tapQuestions(analyse(BAKERY), {}, {}));
  it('is readable, and survives any typed text inside a longer chat', () => {
    const text = replyText(link, { 0: 'I will write it', 2: 'now', 3: 'airy' });
    expect(text).toContain('Should that be part of this project?\nNow');
    fc.assert(fc.property(fc.string({ unit: 'grapheme', maxLength: 100 }), (s) => {
      const r = readReply(`[10:02] Client: ${replyText(link, { 0: s, 2: 'later' })}\nThanks!`);
      expect(r.ok && r.value.values).toEqual([...(s.trim() ? [{ index: 0, value: s.trim() }] : []), { index: 2, value: 'later' }]);
    }));
  });
  it('explains what is wrong with a bad one', () => {
    const text = replyText(link, { 2: 'now' });
    expect(readReply('Sounds good!')).toEqual({ ok: false, problem: 'none' });
    expect(readReply(text.slice(0, -3))).toEqual({ ok: false, problem: 'damaged' });
    expect(readReply(text.replace('BR1.', 'BR7.'))).toEqual({ ok: false, problem: 'newer' });
    expect(readReply(replyText(link, { 0: 'x'.repeat(MAX_ANSWER + 1) })).ok).toBe(false);
  });
  it('only accepts options the question offered', () => {
    const [text, , feature, style] = link.questions;
    expect([validValue(feature!, 'bold'), validValue(style!, 'now'), validValue(feature!, 'constructor'), validValue(feature!, 'no'), validValue(text!, 'now')]).toEqual([false, false, false, true, true]);
  });
  it('belongs to one brief', () => expect(linkFor('brief-2', link.questions).tag).not.toBe(link.tag));
});

describe('the picture', () => {
  it('draws the bakery with five unnamed pages and a doubtful blog', () => {
    const p = picture(analyse(BAKERY), {});
    expect(p).toMatchObject({ pages: { shape: 'solid', count: 5, names: [] }, blog: 'dashed', look: { shape: 'dashed' }, photos: 'solid', text: 'blank' });
    expect(p.features).toEqual([]);
  });
  it('sharpens with each answer', () => {
    const qs = [{ id: '1', decision: 'content' as const, question: 'Who will write the text?', about: 'the text', text: 'I will write it' }];
    const p = picture(analyse(BAKERY, qs, [blog('now'), look]), {});
    expect(p).toMatchObject({ blog: 'solid', look: { shape: 'solid', style: 'bold' }, text: 'solid', photos: 'solid' });
  });
  it('uses page names only when the client gave them', () => {
    expect(picture(analyse(SAMPLES[2]!.text), {}).pages.names).toEqual(['home', 'about', 'classes', 'contact']);
    expect(picture(analyse('We need a website.'), {}).pages).toEqual({ shape: 'blank', names: [], versions: [] });
    expect(picture(analyse(SAMPLES[3]!.text), {}).pages.versions).toEqual([5, 8]);
  });
  it('covers all 13 decisions in words', () => {
    const said = picture(analyse('Hello'), {}).words.join(' ');
    for (const d of DECISIONS.filter((x) => !['scope', 'features', 'content', 'branding'].includes(x.id))) expect(said).toContain(d.name);
  });
});

describe('saved work', () => {
  it('from the first release still opens', () => {
    const v1 = { draft: 'a', message: 'a', edits: { budget: 'x' }, ticked: ['t'], tab: 'checklist' };
    expect(readSession(v1)).toEqual({ ...EMPTY, ...v1 });
    expect(readSession({ message: 5 })).toBeNull();
  });
  it('a reply is added once per question, and removing a pick opens it again', () => {
    const pick = { decision: 'features' as const, about: 'a blog', question: 'Blog?' };
    let s = reduce(EMPTY, { type: 'reply', code: 'c', answers: [], picks: [{ ...pick, choice: 'later' }], notes: { 'blog-1': 'Me' } });
    s = reduce(s, { type: 'reply', code: 'd', answers: [], picks: [{ ...pick, choice: 'now' }], notes: {} });
    expect(s.picks).toEqual([{ ...pick, choice: 'now', id: '2' }]);
    expect(s.fromClient).toEqual(['blog-1']);
    expect(reduce(s, { type: 'unpick', id: '2' }).picks).toEqual([]);
  });
  it('editing the message keeps the version already read', () => {
    const read = reduce(EMPTY, { type: 'read', text: 'old' });
    const typed = reduce(reduce(read, { type: 'edit-message' }), { type: 'draft', text: 'new' });
    expect(typed.message).toBe('old');
    expect(reduce(typed, { type: 'keep-message' })).toEqual(read);
  });
});
