import { clauses, sentences, type Span } from './split';
import type { ReasonCode } from './types';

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

export type Context =
  | { kind: 'wanted' }
  | { kind: 'refused' }
  | { kind: 'doubt'; reason: ReasonCode };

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
  followedBy?: string;
};

/** Reads the words around a phrase. Anything we can't settle comes back as doubt. */
export function readContext(text: string, sentence: Sentence, at: Span, opts: ContextOptions = {}): Context {
  const { parts } = sentence;
  const first = parts.findIndex((p) => p.end > at.start);
  let last = first;
  while (last + 1 < parts.length && parts[last + 1]!.start < at.end) last++;
  if (first < 0) return { kind: 'doubt', reason: 'undecided' };

  const say = (p: Span) => text.slice(p.start, p.end);
  const has = (p: Span) => DOUBT.test(say(p));
  const here = parts.slice(first, last + 1);
  let doubt = here.some(has);

  // "Maybe a blog, a gallery": the maybe carries on until the client commits to something.
  for (let i = first - 1, blocked = COMMIT.test(here.map(say).join(' ')); i >= 0 && !blocked && !doubt; i--) {
    doubt = has(parts[i]!);
    blocked = COMMIT.test(say(parts[i]!));
  }
  // "A blog would work, but let's see": trailing doubt with no detail of its own points back.
  for (let i = last + 1; i < parts.length && !doubt; i++) {
    const part = parts[i]!;
    if (opts.hasOwnDetail?.(part)) break;
    doubt = has(part) || (!opts.saysNo && TAIL_NO.test(say(part)));
  }
  if (opts.followedBy && TAKES_BACK.test(opts.followedBy)) return { kind: 'doubt', reason: 'changed' };
  if (doubt) return { kind: 'doubt', reason: 'undecided' };

  const whole = text.slice(sentence.start, sentence.end);
  if (/\?["')\s]*$/.test(whole) && !REQUEST.test(whole)) return { kind: 'doubt', reason: 'question' };

  const before = text.slice(parts[first]!.start, at.start);
  const after = text.slice(at.end, Math.max(at.end, parts[last]!.end));
  if (HEARSAY.test(before)) return { kind: 'doubt', reason: 'elsewhere' };
  // "We run a studio and need a blog" is a request; "our old site had a blog" isn't.
  const possession = before.match(ELSEWHERE);
  if (!opts.ownsPossession && possession && !COMMIT.test(before.slice(possession.index! + possession[0].length))) return { kind: 'doubt', reason: 'elsewhere' };

  if (!opts.ownsNegation && !DOUBLE_NO.test(before)) {
    if (STRONG_AFTER.test(after)) return { kind: 'refused' };
    const strong = [...before.matchAll(STRONG_NO)];
    const covered = (i: number) => strong.some((s) => i >= s.index && i < s.index + s[0].length);
    const loose = [...before.matchAll(ANY_NO)].filter((m) => !covered(m.index));
    // Two negatives, or one we don't recognise as a refusal, is for the client to explain.
    if (strong.length > 1 || loose.length > 0) return { kind: 'doubt', reason: 'weak-refusal' };
    if (after.search(ANY_NO) >= 0) return { kind: 'doubt', reason: 'weak-refusal' };
    if (strong.length === 1) {
      const between = before.slice(strong[0]!.index + strong[0]![0].length);
      return COMMIT.test(between) ? { kind: 'doubt', reason: 'weak-refusal' } : { kind: 'refused' };
    }
  }
  if (opts.mustBeAsked) {
    const elsewhere = (p: Span, i: number) => i <= last || !opts.hasOwnDetail?.(p);
    const asked = parts.some((p, i) => elsewhere(p, i) && ASKS.test(say(p)));
    const inList = (from: number, to: number) => {
      let rest = '';
      for (let i = from; i < to; i++) rest += opts.others?.some((o) => i >= o.start && i < o.end) ? ' ' : text[i];
      return FILLER.test(rest);
    };
    const bare = inList(parts[first]!.start, at.start) && inList(at.end, Math.max(at.end, parts[last]!.end));
    if (!asked && !bare) return { kind: 'doubt', reason: 'unread' };
  }
  return { kind: 'wanted' };
}
