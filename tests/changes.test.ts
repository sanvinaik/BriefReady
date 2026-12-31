import { describe, expect, test } from 'vitest';
import { analyse } from '../src/engine/analyse';
import { changeReply, changesIn, SAMPLE_LATER } from '../src/engine/changes';
import { SAMPLES } from '../src/engine/samples';
import { readChat, readFile } from '../src/importFile';
import { EMPTY, reduce } from '../src/session';
import { approvalText, checkApproval, readSheet, sheetHash, sheetOf, sheetTag } from '../src/signoff';

const bakery = analyse(SAMPLES[0]!.text);
const short = (text: string, a = bakery) => changesIn(text, a).map((c) => [c.quote, c.effect, ...(c.open ? ['open'] : []), ...(c.before ? [c.before.quote] : [])]);

describe('a later message', () => {
  test('the sample shows each kind of change', () => {
    expect(short(SAMPLE_LATER)).toEqual([
      ['8 pages', 'changed', '5-page website'],
      ['online shop', 'added'],
      ['blog', 'dropped', 'Maybe a blog later'],
      ['15 January', 'same', 'by 15 January'],
    ]);
  });
  test('asking about something is not agreeing to it', () => {
    expect(short('Could we also have a contact form?')).toEqual([['contact form', 'added', 'open']]);
    expect(short('Maybe we need 6 pages.')).toEqual([['6 pages', 'changed', 'open', '5-page website']]);
  });
  test('every quote is exact, and the reply repeats both sides', () => {
    const found = changesIn(SAMPLE_LATER, bakery);
    for (const c of found) expect(SAMPLE_LATER.slice(c.start, c.end)).toBe(c.quote);
    const reply = changeReply(found);
    expect(reply).toContain('“8 pages” (before: “5-page website”)');
    expect(reply).not.toContain('15 January');
  });
  test('adding it asks about the clash instead of choosing', () => {
    let s = reduce(EMPTY, { type: 'read', text: SAMPLES[0]!.text });
    s = { ...s, picks: [{ id: '1', decision: 'features', about: 'a blog', question: '', choice: 'later' }] };
    s = reduce(reduce(s, { type: 'later', text: 'We need 8 pages. We want a blog.' }), { type: 'add-later', topics: ['a blog'] });
    expect(s.picks).toEqual([]);
    expect(s.later).toBe('');
    const scope = analyse(s.message!, s.answers, s.picks).decisions.find((d) => d.id === 'scope')!;
    expect(scope.label).toBe('unclear');
    expect(scope.findings.map((f) => f.evidence.quote)).toEqual(['5-page website', '8 pages']);
  });
});

describe('files', () => {
  const bytes = (s: string) => new TextEncoder().encode(s);
  test('a WhatsApp export keeps one person and drops the dates', () => {
    for (const text of [
      '12/03/26, 2:02 pm - Messages are end-to-end encrypted.\n12/03/26, 2:02 pm - Priya: We need 5 pages\nand a blog\n12/03/26, 2:03 pm - Sam: By when?\n12/03/26, 2:04 pm - Priya: <Media omitted>\n12/03/26, 2:05 pm - Priya: By 15 January',
      '[12/03/2026, 14:02:11] Priya: We need 5 pages\nand a blog\n[12/03/2026, 14:03:00] Sam: By when?\n[12/03/2026, 14:04:00] Priya: image omitted\n[12/03/2026, 14:05:00] Priya: By 15 January',
    ]) {
      const chat = readChat(text)!;
      expect(chat.people.map((p) => p.name)).toEqual(['Priya', 'Sam']);
      expect(chat.only('Priya')).toBe('We need 5 pages\nand a blog\nBy 15 January');
    }
    expect(readChat(SAMPLES[0]!.text)).toBeNull();
    expect(readChat('We need it by 15/01/2027, 10:00 please')).toBeNull();
  });
  test('an email gives its plain text, without the quoted reply', () => {
    const mail = 'From: a@b.c\r\nContent-Type: multipart/alternative;\r\n boundary="xx"\r\n\r\n--xx\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nBudget is =E2=82=B940,000 for=\r\n the site.\r\n\r\nOn Monday, Sam wrote:\r\n> It costs 90,000\r\n--xx\r\nContent-Type: text/html\r\n\r\n<b>no</b>\r\n--xx--';
    expect(readFile('a.eml', bytes(mail))).toEqual({ ok: true, text: 'Budget is ₹40,000 for the site.' });
    expect(readFile('b.EML', bytes(`Content-Transfer-Encoding: base64\n\n${btoa('We need a blog')}`))).toEqual({ ok: true, text: 'We need a blog' });
    expect(readFile('c.eml', bytes('Content-Type: text/html\n\n<b>x</b>')).ok).toBe(false);
  });
  test('other files are refused with a reason', () => {
    expect(readFile('a.pdf', bytes('x')).ok).toBe(false);
    expect(readFile('a.txt', new Uint8Array([0xc3, 0x28])).ok).toBe(false);
    expect(readFile('a.txt', bytes(' \n')).ok).toBe(false);
    expect(readFile('a.txt', new Uint8Array(1_000_001)).ok).toBe(false);
    expect(readFile('a.txt', bytes('Hello'))).toEqual({ ok: true, text: 'Hello' });
  });
});

describe('approval', () => {
  const sheet = sheetOf(bakery, { budget: 'Agreed on the phone' }, {}, []);
  const tag = sheetTag('b1', sheet);
  const link = sheetHash('b1', sheet)!;
  test('the link carries the brief and nothing else', () => {
    expect(readSheet(link)).toEqual({ ok: true, value: { tag, sheet } });
    expect(JSON.stringify(sheet)).not.toContain('Something modern');
    expect(sheet.rows.find((r) => r[0] === 5)).toEqual([5, [], [], 'Agreed on the phone']);
  });
  test('damaged and oversized links are caught', () => {
    expect(readSheet(link.slice(0, -1))).toMatchObject({ ok: false, problem: 'damaged' });
    expect(readSheet(link.replace('=1.', '=2.'))).toMatchObject({ ok: false, problem: 'newer' });
    expect(sheetHash('b1', { ...sheet, more: [['q', 'x'.repeat(2001), 0]] })).toBeNull();
  });
  test('an approval only counts for the version they read', () => {
    const text = approvalText(tag);
    expect(checkApproval(`Priya: ${text}`, tag, [])).toEqual({ ok: true, tag });
    expect(checkApproval(text, 'newer123', [tag])).toMatchObject({ message: expect.stringContaining('earlier version') });
    expect(checkApproval(text, 'newer123', [])).toMatchObject({ message: expect.stringContaining('another brief') });
    expect(checkApproval(text.slice(0, -1), tag, [])).toMatchObject({ message: expect.stringContaining('missing or changed') });
    expect(checkApproval('Looks good', tag, [])).toMatchObject({ message: expect.stringContaining('no approval code') });
  });
});
