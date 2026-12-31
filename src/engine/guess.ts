import { readContext, readSentences, type Sentence } from './context';
import { dateValue, DATE, DETECTORS, LANGUAGE, MONEY, MONTH, N, NUM, PAGE, pageCount, plain, rx, SERVICE, STUFF } from './detect';
import { askedFor } from './outputs';
import { choiceName, isIn, isStyle } from './picks';
import type { Span } from './split';
import type { Analysis, Finding } from './types';

/** What the client's words say about one claim in a draft. "none" never means the claim is untrue. */
export type Result = 'match' | 'unsure' | 'different' | 'none';
export type Support = { quote: string; asked?: string; picked?: true };
export type Claim = Span & { quote: string; topic: string; result: Result; support?: Support };

type Kind = 'pages' | 'page' | 'feature' | 'date' | 'duration' | 'price' | 'device' | 'language' | 'service' | 'who' | 'domain' | 'other';
/** `key` is the value once the wording is taken out: "five pages" and "5-page website" are both 5. */
export type Mention = Span & { kind: Kind; key: string; topic: string };
export type Item = { kind: Kind; key: string; says: 'yes' | 'no' | 'unsure'; support: Support; aside?: boolean };

/** The client can only mean one of these, so a second value contradicts the first. */
const ONE_VALUE: Kind[] = ['pages', 'date', 'price', 'domain'];

const DAYS = { hour: 1 / 24, day: 1, week: 7, month: 30, year: 365 };
const number = (s: string) => NUM[s.toLowerCase()] ?? Number(s);

function days(m: string): string {
  const unit = m.match(/hour|day|week|month|year/i)![0].toLowerCase() as keyof typeof DAYS;
  const amounts = [...m.matchAll(new RegExp(`\\b(?:${N}|an?|few|couple)\\b`, 'gi'))].map((x) => x[0].toLowerCase());
  return amounts.map((x) => (x === 'few' || x === 'couple' ? x : x === 'a' || x === 'an' ? DAYS[unit] : number(x) * DAYS[unit])).join('-');
}

function price(m: string): string {
  const text = m.toLowerCase();
  const amount = Number(text.match(/\d[\d,]*(?:\.\d+)?/)?.[0].replace(/,/g, '') ?? 0);
  const times = /\d ?k\b|thousand/.test(text) ? 1000 : /lakh/.test(text) ? 100_000 : 1;
  const currency = /₹|\brs|inr|rupee|lakh/.test(text) ? 'inr' : /\$|usd|dollar/.test(text) ? 'usd' : /£|gbp|pound/.test(text) ? 'gbp' : /€|eur/.test(text) ? 'eur' : '';
  return `${currency}|${amount * times}`;
}

function who(m: string, by: 'client' | 'maker'): string {
  const subject = m.match(/^(?:my |our |your )?[\p{L}]+/u)![0].toLowerCase();
  const self = /^(?:i|we|my|our)\b/.test(subject);
  const other = /^(?:you|your)\b/.test(subject);
  const side = by === 'client' ? (other ? 'maker' : 'client') : self ? 'maker' : 'client';
  const parts = [/text|copy|content|words|wording|descriptions/i.test(m) && 'text', /photo|picture|image|content/i.test(m) && 'photos', /video/i.test(m) && 'videos'].filter(Boolean);
  return `${side}|${self || other ? '' : subject}|${parts.join('+')}`;
}

const pageName = (m: string) => plain(m).replace(/ ?pages?$/, '').replace(/^(?:an?|the) /, '').replace(/^(about|contact) us$/, '$1');

type Reader = { kind: Kind; topic: string | ((m: string) => string); pattern: RegExp; key: (m: string, by: 'client' | 'maker') => string; test?: (m: string, by: 'client' | 'maker') => boolean };
const same = (key: string) => () => key;
const extra = (topic: string, words: string): Reader => ({ kind: 'other', topic, pattern: rx(words), key: same(topic) });

const FEATURES: Reader[] = DETECTORS.filter((d) => d.decision === 'features' && !d.vague && d.topic !== 'a shop').map((d) => ({
  kind: 'feature', topic: d.topic, pattern: d.pattern, key: same(d.topic),
}));

/** Most specific first: a phrase is only ever counted once. */
const READERS: Reader[] = [
  { kind: 'who', topic: 'who provides the content', key: who,
    pattern: rx(`(?:my |our |your )?[\\p{L}]+(?:(?:['’]ll| will| can| (?:is|are) going to) (?:need to |be |also )?| (?=provide|supply|send|write|take|handle))(?:send(?:ing)?|provid(?:e|ing)|suppl(?:y|ying)|writ(?:e|ing)|shar(?:e|ing)|tak(?:e|ing)|handl(?:e|ing)|creat(?:e|ing)) (?:you |us )?(?:(?:the|all|our|my|your|some|any|new|website|product|of) ){0,4}(?:${STUFF})(?: (?:and|&) (?:the )?(?:${STUFF}))?`) },
  { kind: 'pages', topic: 'the number of pages', key: pageCount, pattern: rx(`(?:${N})[- ]?(?:page|pages|pager)(?: (?:web ?site|site))?|landing page`) },
  extra('revisions', `(?:(?:${N}|unlimited) )?(?:rounds? of )?(?:revisions?|changes rounds?)`),
  { kind: 'price', topic: 'the price', key: price, pattern: rx(MONEY) },
  { kind: 'date', topic: 'a date', key: dateValue, pattern: rx(DATE) },
  { kind: 'date', topic: 'a date', key: (m) => plain(m).replace(/^(?:by|before|in|on|the) /, ''),
    pattern: rx(`(?:early|mid|late|end of|by|before)[- ](?:${MONTH})(?! \\d)|(?:this|next) (?:week|month|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday)`) },
  { kind: 'duration', topic: 'a length of time', key: days,
    pattern: rx(`(?:(?:${N}) ?(?:-|–|to) ?)?(?:${N}|an?|a few|a couple of)[- ](?:working |business |full )?(?:hours?|days?|weeks?|months?|years?)`) },
  ...FEATURES,
  { kind: 'page', topic: (m) => `the ${pageName(m)} page`, key: pageName, pattern: rx(`(?:${PAGE}|classes) pages?`) },
  { kind: 'device', topic: 'phones', key: same('phones'), pattern: rx('(?:fully )?responsive|mobile[- ](?:friendly|first|ready|optimi[sz]ed)|(?<!(?:by|the|over|a) )(?:smart ?|mobile )?phones?(?! (?:calls?|numbers?))|(?:on |for )mobiles?') },
  { kind: 'device', topic: 'devices', key: same('all'), pattern: rx('(?:all|every|any) (?:devices?|screen(?: sizes?)?)') },
  { kind: 'device', topic: 'tablets', key: same('tablets'), pattern: rx('tablets?|ipads?') },
  { kind: 'device', topic: 'computers', key: same('computers'), pattern: rx('laptops?|desktops?|computers?') },
  { kind: 'language', topic: (m) => m, key: plain, pattern: rx(LANGUAGE), test: (m, by) => by === 'client' || /^\p{Lu}/u.test(m) },
  { kind: 'service', topic: (m) => m, key: plain, pattern: rx(`${SERVICE}|word ?press|wix|webflow|squarespace|google ads|gmail|hostinger|godaddy|netlify|vercel`) },
  { kind: 'domain', topic: 'the domain', key: (m) => (/\b(?:have|own|bought|registered|got|your|our|existing|current|already)\b(?!.*\bneed\b)/i.test(m) && !/n[’']t|do not/i.test(m) ? 'has' : 'needs'),
    pattern: rx('(?:(?:already |do not |don[’\']?t |haven[’\']?t )?(?:have|own|bought|got|registered|need) (?:a |an |the |our |any )?|(?:your|our) (?:existing |current |own )?|(?:the )?(?:existing|current) )?domain(?: name)?(?: you already (?:have|own))?') },
  extra('hosting', '(?:free |yearly |managed )?hosting'),
  extra('accessibility', 'wcag(?: ?2(?:\\.\\d)?)?(?: ?(?:aaa|aa|a))?|screen readers?|accessibility|accessible'),
  extra('upkeep', '(?:(?:free|ongoing|monthly|yearly|regular) )?maintenance|(?:free|ongoing|monthly|yearly|technical|post-launch|after-launch) (?:support|updates)|(?:update|maintain|look after) (?:it|the (?:web ?)?site)'),
  extra('SEO', '(?:basic |on-page |full )?seo|search engine optimi[sz]ation|(?:rank|show up) (?:higher )?(?:on|in) google'),
  extra('analytics', 'analytics|visitor (?:stats|statistics|tracking)'),
  extra('an admin area', 'cms|content management(?: system)?|admin (?:panel|area|dashboard)|dashboard'),
  extra('animations', 'animations?|animated [\\p{L}]+'),
  extra('social media links', 'social (?:media )?(?:links|icons|feeds?|buttons)'),
  extra('a logo', 'logo (?:design|redesign)|(?:new|custom) logo'),
  extra('copywriting', 'copy ?writing|professional copy'),
  extra('photography', 'photography|photo ?shoot|stock (?:photos|images)'),
  extra('a security certificate', 'ssl(?: certificate)?'),
  extra('an app', '(?:mobile|phone|ios|android) app'),
  extra('training', 'training(?: session)?s?'),
];

const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

export function mentionsIn(text: string, by: 'client' | 'maker'): Mention[] {
  const found: Mention[] = [];
  const add = (r: Reader, start: number, quote: string) => {
    const span = { start, end: start + quote.length };
    if (found.some((f) => overlaps(f, span)) || r.test?.(quote, by) === false) return;
    found.push({ ...span, kind: r.kind, key: r.key(quote, by), topic: typeof r.topic === 'string' ? r.topic : r.topic(quote) });
  };
  for (const r of READERS) for (const m of text.matchAll(r.pattern)) add(r, m.index, m[0]);
  // "Home, About and Menu pages" makes one claim per page.
  const page = READERS.find((r) => r.kind === 'page')!;
  for (const d of DETECTORS.filter((x) => x.topic === 'the pages')) {
    for (const list of text.matchAll(d.pattern)) {
      if (!/\bpages?\b|\bhome\b|\babout\b/i.test(list[0])) continue;
      for (const m of list[0].matchAll(/[\p{L}]+(?: us| page)?/giu)) {
        if (!/^(?:and|the|an?|pages?|or)$/i.test(m[0])) add(page, list.index + m.index, m[0]);
      }
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

const says = (f: Finding): Item['says'] => (f.label === 'unclear' ? 'unsure' : f.ruledOut ? 'no' : 'yes');

/** Everything the client has said, picked or taken back, reduced to values a claim can be compared with. */
export function clientItems(a: Analysis): Item[] {
  const items: Item[] = [];
  const support = (f: Finding): Support => ({ quote: f.evidence.quote, ...(askedFor(a, f) && { asked: askedFor(a, f) }) });
  const current = a.decisions.flatMap((d) => d.findings);
  const replaced = a.decisions.flatMap((d) => d.replaced);

  // Findings first: short answers such as "Yes" or "five" only make sense with their question.
  for (const f of current) {
    const base = { says: says(f), support: support(f) };
    if (f.decision === 'features' && f.topic !== 'features') items.push({ ...base, kind: 'feature', key: f.topic });
    if (f.topic === 'the number of pages') items.push({ ...base, kind: 'pages', key: pageCount(f.evidence.quote) });
    if (f.decision === 'budget' && /\d/.test(f.evidence.quote)) items.push({ ...base, kind: 'price', key: price(f.evidence.quote) });
  }

  const read = (sourceId: string, text: string, asked?: string) => {
    const sentences = readSentences(text);
    for (const m of mentionsIn(text, 'client')) {
      if (m.kind === 'feature' || m.kind === 'pages' || m.kind === 'price') continue;
      const here = (f: Finding) => f.evidence.sourceId === sourceId && overlaps(f.evidence, m);
      if (replaced.some(here)) continue;
      const finding = current.find(here);
      const quote = text.slice(m.start, m.end);
      let state: Item['says'];
      if (finding) state = says(finding);
      else {
        const sentence = sentences.find((s) => s.start <= m.start && s.end >= m.start);
        if (!sentence) continue;
        const context = readContext(text, sentence, m, { ownsPossession: m.kind === 'domain', ownsNegation: m.kind === 'domain', mustBeAsked: m.kind === 'service' || m.kind === 'other' });
        state = context.kind === 'doubt' ? 'unsure' : context.kind === 'refused' ? 'no' : 'yes';
      }
      const aside = finding?.label === 'unclear' && finding.reason === 'other-subject';
      items.push({ kind: m.kind, key: m.key, says: state, support: { quote: finding ? finding.evidence.quote : quote, ...(asked && { asked }) }, ...(aside && { aside }) });
    }
  };
  if (a.readable) read('message', a.source.text);
  for (const x of a.answers) read(`answer-${x.id}`, x.text, x.question);

  // "No photos yet" doesn't say who will take them, but it does bear on it.
  for (const f of current) {
    if (f.decision === 'content' && f.label === 'unclear' && f.reason === 'incomplete') {
      items.push({ kind: 'who', key: who(`x will send ${f.evidence.quote}`, 'client'), says: 'unsure', support: support(f) });
    }
  }
  for (const p of a.picks) {
    if (!isStyle(p.choice) && p.about) items.push({ kind: 'feature', key: p.about, says: isIn(p) ? 'yes' : 'no', support: { quote: choiceName(p.choice), asked: p.question, picked: true } });
  }
  return items;
}

const equal = (kind: Kind, a: string, b: string) => {
  if (kind !== 'price') return a === b;
  const [ca, na] = a.split('|');
  const [cb, nb] = b.split('|');
  return na === nb && (!ca || !cb || ca === cb);
};

function compareWho(key: string, items: Item[]): { result: Result; support?: Support } {
  const [side, name, parts] = key.split('|') as [string, string, string];
  let match: Item | undefined;
  let open = false;
  for (const part of parts.split('+')) {
    const known = items.filter((i) => i.kind === 'who' && i.key.split('|')[2]!.split('+').includes(part));
    const unsure = known.find((i) => i.says === 'unsure');
    if (unsure) return { result: 'unsure', support: unsure.support };
    const clash = known.find((i) => {
      const [s, n] = i.key.split('|');
      return s !== side || (!!name && !!n && n !== name);
    });
    if (clash) return { result: 'different', support: clash.support };
    if (known[0]) match ??= known[0];
    else open = true;
  }
  return match && !open ? { result: 'match', support: match.support } : { result: 'none' };
}

export function compare(m: Mention, left: boolean, items: Item[]): { result: Result; support?: Support } {
  if (m.kind === 'who') return compareWho(m.key, items);
  const kin = items.filter((i) => i.kind === m.kind);
  const same = kin.filter((i) => equal(m.kind, i.key, m.key));
  const unsure = same.find((i) => i.says === 'unsure');
  if (unsure) return { result: 'unsure', support: unsure.support };
  if (same[0]) return { result: (same[0].says === 'no') === left ? 'match' : 'different', support: same[0].support };
  // Different currencies or another date for something else say nothing about this claim.
  const other = ONE_VALUE.includes(m.kind) ? kin.find((i) => !i.aside) : undefined;
  return other ? { result: 'different', support: other.support } : { result: 'none' };
}

/** Checks a draft against the client's words. It can only find claims it has a rule for. */
export function guessCheck(draft: string, a: Analysis): Claim[] {
  const items = clientItems(a);
  const sentences = readSentences(draft);
  const out: Claim[] = [];
  for (const m of mentionsIn(draft, 'maker')) {
    const sentence: Sentence | undefined = sentences.find((s) => s.start <= m.start && s.end >= m.start);
    if (!sentence) continue;
    const words = draft.slice(sentence.start, sentence.end);
    // Asking about a blog isn't promising one.
    if (/\?["')\s]*$/.test(words)) continue;
    const context = readContext(draft, sentence, m, { ownsPossession: true, ownsNegation: m.kind === 'domain' });
    out.push({ start: m.start, end: m.end, quote: draft.slice(m.start, m.end), topic: m.topic, ...compare(m, context.kind === 'refused', items) });
  }
  return out;
}


export const RESULTS: { id: Result; name: string }[] = [
  { id: 'none', name: 'No matching quote found' },
  { id: 'different', name: 'Client said something different' },
  { id: 'unsure', name: 'Client was unsure' },
  { id: 'match', name: 'Matches the client’s words' },
];

/** Written for this app. It adds things the bakery never mentioned. */
export const SAMPLE_DRAFT =
  'Thanks for getting in touch! We would love to build the website for your bakery.\n\nYou will get a 5-page website that is fully responsive and includes a blog, so you can share new recipes. Priya will send the photos, and we will write the text.\n\nThe whole project takes two weeks, so it will be live by 15 January. The price is ₹45,000, with three months of free support.';
