import { clauses, sentences, type Span } from './split';
import type { ReasonCode, RuleId } from './types';

const DOUBT = new RegExp(
  [
    'maybe', 'perhaps', 'possibly', 'potentially', 'probably', 'hopefully', 'ideally', 'might',
    'may (?:be|want|need|add|also|have|not)', 'could be', '(?:not|n[\'’]t) (?:really |entirely |quite |yet )?(?:sure|certain|decided)',
    'unsure', 'undecided', 'if', 'unless', 'nice to have', '(?:would|will|might|could) be (?:nice|great|good|cool|lovely)',
    'optional(?:ly)?', 'eventually', '(?<!no )later', 'for now', 'someday', 'some day', 'one day', 'at some point',
    'in (?:the )?future', 'down the (?:line|road)', 'consider(?:ing)?', 'thinking (?:about|of)', 'wondering',
    'let[\'’]s see', 'we[\'’]ll see', 'depend(?:s|ing)', 'tbd', 'tbc', 'or something', 'or so', 'kind of', 'sort of',
    'i (?:think|guess|suppose)', 'we (?:think|guess|suppose)', 'open to', '(?:what|how) about', 'either', '(?:not a|low) priority', 'can wait', 'hold off', 'on hold', 'another time', 'not (?:right )?now', 'next year', 'postpone', 'phase (?:2|two)',
    'still (?:thinking|deciding|debating|discussing)', 'not (?:definite|final|confirmed|set in stone)', 'to be (?:confirmed|decided|discussed)', 'up in the air',
    'toying with', 'tempted', 'in two minds', 'subject to', 'when(?:ever)? (?:we|i) (?:have|get) (?:the )?time', '(?:maybe|or|perhaps) not', 'on second thoughts?',
    'never ?mind', 'changed (?:my|our) minds?', '(?:scrap|forget|skip|drop|ignore) (?:that|it)', '(?:was|were) (?:going to|hoping)', 'if possible', 'doubt', '(?:talk|chat|ask) about', 'discuss', 'know if', 'could (?:also )?(?:add|have|include|do)', 'suggested', 'wish', '(?:could|might) (?:work|help|be)', 'worth it', 'only if', 'one for',
  ].map((p) => `\\b${p}\\b`).join('|'),
  'i',
);

// A trailing "but I don't" or "actually no" takes back whatever came before it.
const TAIL_NO =
  /^(?:(?:but|and|though|although|actually)\s+)*(?:(?:i|we)(?: really)? (?:do not|don['’]?t|am not|are not|aren['’]?t)\b|(?:i|we)['’](?:m|re) not\b|(?:no|nah|not really|not yet)$)|^(?:but|though|although|however)\b.*(?:\b(?:no|not|nobody|never|cannot|too|unlikely)\b|n['’]t\b)/i;
const TAKES_BACK =
  /^(?:(?:oh|wait|sorry|hmm|actually|no)[,.\s]+)*(?:no|nope|nah)[.!\s]*$|\b(?:scrap|skip|forget|drop|ignore|cancel|leave) (?:that|it|this|the last)\b|\bnever ?mind\b|\bchanged (?:my|our) minds?\b|\b(?:not sure|unsure|undecided|not certain|(?:have not|haven['’]?t) decided)(?: (?:about|on|of))?(?: (?:that|this|it|yet|though|either))*[.!\s]*$|\b(?:maybe|perhaps|or|actually|probably|might|may),? (?:no|not)\b|\bstill (?:thinking|deciding)\b|\b(?:not|n['’]t) (?:definite|final|confirmed|hold me to)\b|\bon second thoughts?,? no\b/i;
const COMMIT = /\b(?:need|want|must|require|include|please|definitely|would like|['’]d like|looking for|has to|have to)\b/i;
const STRONG_NO =
  /\b(?:no longer (?:need|want)|no(?! (?:rush|later|more than|less than|problem|matter|longer|idea))|without|skip|scrap|drop|forget|leave out|exclude|remove|get rid of|avoid|ignore|(?:do not|don['’]?t|does not|doesn['’]?t|did not|didn['’]?t) (?:really |actually )?(?:need|want|require|include|add)|not (?:a|an|the|any)|nor)\b/gi;
const ANY_NO = /\b(?:not(?! (?:only|just))|never|cannot|instead of|rather than|stop(?:ped)?|hates?|dislikes?|hold|against|fed up with|tired of|less|fewer)\b|n['’]t\b/gi;
const STRONG_AFTER = /^\s*(?:is|are|['’]s)?\s*(?:n['’]t|not)\s+(?:needed|required|necessary|wanted)\b/i;
const DOUBLE_NO = /\b(?:do not|don['’]?t|never) (?:forget|skip|drop|leave out)\b/i;
const ELSEWHERE =
  /\b(?:old|current|currently|existing|previous|previously|competitors?|used to|last (?:web)?site|already (?:have|had|got)|(?:we|i) (?:have|had|run|own)|our blog|friend['’]?s|cousin['’]?s|supplier|rivals?|neighbou?r)\b/i;
const HEARSAY = /\b(?:says?|said|thinks?|thought|reckons?|told (?:me|us)|everyone)\b/i;
// People can talk a feature down in endless ways, so confirming one needs a sign that it's being asked for.
const ASKS =
  /\b(?:needs?|wants?|must(?:[- ]haves?)?|(?<!you )should|require[sd]?|include|add|set up|build|make|create|with|please|would (?:like|love)|looking for|(?:has|have) to|able to|definitely|yes|don['’]?t forget|(?:will|can|to) (?:have|order|book|pay|log|sign|buy|browse|see|read)|that has)\b|['’](?:d (?:like|love)|ll need)\b/i;
const FILLER = /^(?:\s|[-*•:.]|\d+[.)]|\b(?:a|an|the|and|or|also|plus|then|our|some|online|simple|new|features?)\b)*$/i;
const REQUEST = /\b(?:can|could|would|will) you (?:please |also |maybe )?(?:build|make|create|design|develop|do|add|include|set up|put)\b/i;

/** `trigger` is where the deciding words sit in the text. */
export type Context = { rule: RuleId; trigger?: Span } & (
  | { kind: 'wanted' }
  | { kind: 'refused' }
  | { kind: 'doubt'; reason: ReasonCode }
);

export type Sentence = Span & { parts: Span[] };

export const soundsUnsure = (text: string) => DOUBT.test(text);

export function readSentences(text: string): Sentence[] {
  return sentences(text).map((s) => ({ ...s, parts: clauses(text, s) }));
}

export type ContextOptions = {
  /** The phrase already accounts for "have", "current" and similar words. */
  ownsPossession?: boolean;
  /** Only confirm when the client is asking for it, not just talking about it. */
  mustBeAsked?: boolean;
  /** The phrase is itself a complete negative statement ("we don't have a domain"). */
  ownsNegation?: boolean;
  /** Does another detail sit in this part? If so its doubt is its own. */
  hasOwnDetail?: (part: Span) => boolean;
  /** Other details nearby, so "a contact form and a map" still reads as a plain list. */
  others?: Span[];
  /** The phrase is itself a plain "no", so "No, we don't" only repeats it. */
  saysNo?: boolean;
  /** The next sentence, when it says nothing of its own: "Actually, scrap that." */
  followedBy?: Span;
};

/** Reads the words around a phrase. Anything we can't settle comes back as doubt, with the words that caused it. */
export function readContext(text: string, sentence: Sentence, at: Span, opts: ContextOptions = {}): Context {
  const { parts } = sentence;
  const first = parts.findIndex((p) => p.end > at.start);
  let last = first;
  while (last + 1 < parts.length && parts[last + 1]!.start < at.end) last++;
  if (first < 0) return { kind: 'doubt', reason: 'undecided', rule: 'unreadable' };

  const say = (p: Span) => text.slice(p.start, p.end);
  /** Where a pattern matches inside a span, as a position in the whole text. */
  const find = (pattern: RegExp, p: Span): Span | undefined => {
    const i = say(p).search(pattern);
    if (i < 0) return undefined;
    const m = say(p).slice(i).match(new RegExp(pattern.source, pattern.flags.replace('g', '')));
    // A pattern with lookbehind can only match again in place, so fall back to one character.
    const found = m && m.index === 0 ? m[0] : say(p).charAt(i);
    const lead = found.length - found.trimStart().length;
    return { start: p.start + i + lead, end: p.start + i + Math.max(lead + 1, found.trimEnd().length) };
  };
  const here = parts.slice(first, last + 1);
  let doubt: Span | undefined;
  for (const p of here) doubt ??= find(DOUBT, p);

  // "Maybe a blog, a gallery": the maybe carries on until the client commits to something.
  for (let i = first - 1, blocked = COMMIT.test(here.map(say).join(' ')); i >= 0 && !blocked && !doubt; i--) {
    doubt = find(DOUBT, parts[i]!);
    blocked = COMMIT.test(say(parts[i]!));
  }
  // "A blog would work, but let's see": trailing doubt with no detail of its own points back.
  for (let i = last + 1; i < parts.length && !doubt; i++) {
    const part = parts[i]!;
    if (opts.hasOwnDetail?.(part)) break;
    doubt = find(DOUBT, part) ?? (!opts.saysNo && TAIL_NO.test(say(part)) ? part : undefined);
  }
  const next = opts.followedBy;
  if (next && TAKES_BACK.test(say(next))) return { kind: 'doubt', reason: 'changed', rule: 'taken-back', trigger: next };
  if (doubt) return { kind: 'doubt', reason: 'undecided', rule: 'doubt', trigger: doubt };

  const whole = say(sentence);
  if (/\?["')\s]*$/.test(whole) && !REQUEST.test(whole)) {
    return { kind: 'doubt', reason: 'question', rule: 'question', trigger: find(/\?["')\s]*$/, sentence) };
  }

  const before: Span = { start: parts[first]!.start, end: at.start };
  const after: Span = { start: at.end, end: Math.max(at.end, parts[last]!.end) };
  const hearsay = find(HEARSAY, before);
  if (hearsay) return { kind: 'doubt', reason: 'elsewhere', rule: 'hearsay', trigger: hearsay };
  // "We run a studio and need a blog" is a request; "our old site had a blog" isn't.
  const possession = find(ELSEWHERE, before);
  if (!opts.ownsPossession && possession && !COMMIT.test(text.slice(possession.end, at.start))) {
    return { kind: 'doubt', reason: 'elsewhere', rule: 'elsewhere', trigger: possession };
  }

  if (!opts.ownsNegation && !DOUBLE_NO.test(say(before))) {
    const rejected = find(STRONG_AFTER, after);
    if (rejected) return { kind: 'refused', rule: 'refused', trigger: rejected };
    const all = (pattern: RegExp, p: Span) =>
      [...say(p).matchAll(pattern)].map((m) => ({ start: p.start + m.index, end: p.start + m.index + m[0].length }));
    const strong = all(STRONG_NO, before);
    const loose = all(ANY_NO, before).filter((m) => !strong.some((s) => m.start >= s.start && m.start < s.end));
    // Two negatives, or one we don't recognise as a refusal, is for the client to explain.
    const mixed = loose[0] ?? (strong.length > 1 ? strong[1] : undefined) ?? all(ANY_NO, after)[0];
    if (mixed) return { kind: 'doubt', reason: 'weak-refusal', rule: 'mixed-refusal', trigger: mixed };
    if (strong[0]) {
      return COMMIT.test(text.slice(strong[0].end, at.start))
        ? { kind: 'doubt', reason: 'weak-refusal', rule: 'mixed-refusal', trigger: strong[0] }
        : { kind: 'refused', rule: 'refused', trigger: strong[0] };
    }
  }
  if (opts.mustBeAsked) {
    const candidates = parts.filter((p, i) => i <= last || !opts.hasOwnDetail?.(p));
    let asked: Span | undefined;
    // Nearest first, so the explanation points at the word that belongs to this detail.
    for (const p of [...candidates.filter((c) => c.start <= at.start).reverse(), ...candidates.filter((c) => c.start > at.start)]) asked ??= find(ASKS, p);
    if (asked) return { kind: 'wanted', rule: 'asked', trigger: asked };
    const inList = (span: Span) => {
      let rest = '';
      for (let i = span.start; i < span.end; i++) rest += opts.others?.some((o) => i >= o.start && i < o.end) ? ' ' : text[i];
      return FILLER.test(rest);
    };
    if (!inList(before) || !inList(after)) return { kind: 'doubt', reason: 'unread', rule: 'not-asked' };
    return { kind: 'wanted', rule: 'listed' };
  }
  return { kind: 'wanted', rule: 'exact' };
}
