import { readSentences, soundsUnsure, type Sentence } from './context';
import { ANSWER_DETECTORS, DETECTORS, NO, NO_SETTLES, SHORT_ANSWERS, YES, YES_SETTLES, type Detector } from './detect';
import { finalCheck, findingId, quoteMatches, type Candidate } from './finalCheck';
import { looksEnglish } from './language';
import type { Span } from './split';
import { DECISIONS, type Analysis, type Answer, type ContentPart, type DecisionState, type Finding, type Pick, type Source } from './types';
import { isIn } from './picks';

const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;
const LONGEST_CLIPPING = 70;

type Entry = { finding: Finding; value?: string };

function candidatesIn(source: Source, sentence: Sentence, detectors: Detector[]): Candidate[] {
  const body = source.text.slice(sentence.start, sentence.end);
  const found: Candidate[] = [];
  for (const d of detectors) {
    for (const m of body.matchAll(d.pattern)) {
      const start = sentence.start + m.index;
      const span = { start, end: start + m[0].length };
      // Detectors run most specific first, so "5-page website" beats "website".
      if (found.some((f) => f.decision === d.decision && overlaps(f.evidence, span))) continue;
      const checked = d.check?.(m[0], body, m.index);
      if (checked === false) continue;
      const reason = d.vague ?? checked;
      found.push({
        decision: d.decision,
        topic: d.topic,
        evidence: { sourceId: source.id, ...span, quote: m[0] },
        sentence,
        ...(reason && { reason }),
        ...(d.partial && { partial: d.partial }),
        ...(d.value && { value: d.value(m[0]) }),
        context: { ownsPossession: d.ownsPossession, ownsNegation: d.ownsNegation },
      });
    }
  }
  return found;
}

/** Puts one sentence's candidates through the final check. */
function check(source: Source, sentence: Sentence, found: Candidate[], followedBy?: Span): Entry[] {
  const out: Entry[] = [];
  for (const c of found) {
    c.context.followedBy = followedBy;
    c.context.others = found.filter((f) => f !== c).map((f) => f.evidence);
    c.context.hasOwnDetail = (part) => found.some((f) => f !== c && overlaps(f.evidence, part));
  }
  for (const c of found) {
    const checked = finalCheck(source, c);
    if (!checked) continue;
    const finding = widen(source, sentence, checked, found);
    if (quoteMatches(source, finding.evidence)) out.push({ finding, value: c.value });
  }
  return out;
}

function readAll(source: Source, find: (s: Sentence) => Candidate[]): { sentences: Sentence[]; entries: Entry[] } {
  const sentences = readSentences(source.text);
  const found = sentences.map(find);
  const entries = sentences.flatMap((s, i) => {
    const next = sentences[i + 1];
    // Only a sentence with nothing of its own can be about the one before it.
    const followedBy = next && found[i + 1]!.length === 0 ? { start: next.start, end: next.end } : undefined;
    return check(source, s, found[i]!, followedBy);
  });
  return { sentences, entries };
}

/** Shows the doubt or refusal along with the detail: "Maybe a blog later" or "No blog", not "blog". */
function widen(source: Source, sentence: Sentence, f: Finding, all: Candidate[]): Finding {
  const needsContext =
    f.label === 'confirmed' ? f.ruledOut : ['undecided', 'weak-refusal', 'elsewhere', 'question', 'unread'].includes(f.reason);
  if (!needsContext) return f;
  const part = sentence.parts.find((p) => p.start <= f.evidence.start && p.end >= f.evidence.end);
  if (!part || part.end - part.start > LONGEST_CLIPPING) return f;
  const crowded = all.some((c) => findingId(c.decision, c.evidence) !== f.id && overlaps(c.evidence, part));
  if (crowded) return f;
  const joiner = source.text.slice(part.start, f.evidence.start).match(/^(?:and|but|so|then|although|though|however)\s+/i);
  const start = part.start + (joiner?.[0].length ?? 0);
  const evidence = { ...f.evidence, start, end: part.end, quote: source.text.slice(start, part.end) };
  return { ...f, id: findingId(f.decision, evidence), evidence };
}

/** Only the client can pick between "5 pages" and "8 pages", or "a blog" and "no blog". */
function markConflicts(entries: Entry[]): Finding[] {
  return entries.map(({ finding, value }) => {
    if (finding.label !== 'confirmed') return finding;
    const clash = entries.find(({ finding: other, value: otherValue }) => {
      if (other === finding || other.label !== 'confirmed' || other.decision !== finding.decision) return false;
      if (value !== undefined && otherValue !== undefined) return value !== otherValue;
      return other.topic === finding.topic && !!other.ruledOut !== !!finding.ruledOut;
    });
    if (!clash) return finding;
    const { id, decision, topic, evidence } = finding;
    const why = { rule: 'conflict' as const, detail: evidence, trigger: clash.finding.evidence };
    return { id, decision, topic, evidence, label: 'unclear', reason: 'conflict', why };
  });
}

/** Reads a client's reply with the same rules, looking only at the decision they were asked about. */
export function readAnswer(answer: Answer): Entry[] {
  const { decision, about, yesNo } = answer;
  const source: Source = { id: `answer-${answer.id}`, text: answer.text };
  const detectors = [...DETECTORS, ...ANSWER_DETECTORS]
    .filter((d) => d.decision === decision && !d.partial)
    // Asked for a budget, "₹40,000" can only be the budget.
    .map((d) => (decision === 'budget' ? { ...d, check: undefined } : d));

  const find = (sentence: Sentence): Candidate[] => {
    const found = candidatesIn(source, sentence, detectors);
    if (found.length > 0) return found;
    for (const part of sentence.parts) {
      const quote = source.text.slice(part.start, part.end);
      const base = { decision, evidence: { sourceId: source.id, ...part, quote }, sentence, context: { ownsPossession: true, ownsNegation: true } };
      const short = SHORT_ANSWERS.find((d) => d.decision === decision && d.pattern.test(quote));
      if (short) return [{ ...base, topic: short.topic, ...(short.value && { value: short.value(quote) }) }];
      const yes = YES.test(quote);
      const no = NO.test(quote);
      const settles = (yes && (yesNo || YES_SETTLES.includes(decision))) || (no && (yesNo || NO_SETTLES.includes(decision)));
      if (settles) return [{ ...base, context: { ...base.context, saysNo: no }, topic: about ?? decision, ...(no && yesNo ? { refusal: true as const } : yes ? { agreement: true as const } : {}) }];
    }
    return [];
  };

  const { sentences, entries } = looksEnglish(answer.text) ? readAll(source, find) : { sentences: [], entries: [] };
  const unsure = sentences.some(
    (s) => soundsUnsure(source.text.slice(s.start, s.end)) && !entries.some((e) => overlaps(e.finding.evidence, s)),
  );
  if (entries.length > 0 && !unsure) return entries;

  // We couldn't read it, or part of it sounds unsure. Quote it all back and keep the question open.
  const start = answer.text.search(/\S/);
  if (start < 0) return [];
  const end = answer.text.trimEnd().length;
  const evidence = { sourceId: source.id, start, end, quote: answer.text.slice(start, end) };
  const reason = unsure || soundsUnsure(evidence.quote) ? 'undecided' : /\?\s*$/.test(evidence.quote) ? 'question' : 'unread';
  return [{ finding: { id: findingId(decision, evidence), decision, topic: about ?? decision, evidence, label: 'unclear', reason, why: { rule: 'unreadable', detail: evidence } } }];
}

const COVERS: Record<ContentPart, RegExp> = {
  text: /\b(?:text|copy|content|words|wording|descriptions|everything|both|all of it)\b/i,
  photos: /\b(?:photos?|photographs|pictures|images|content|everything|both|all of it)\b/i,
};
export const partsCovered = (quote: string) => (['text', 'photos'] as const).filter((p) => COVERS[p].test(quote));

/** "Priya will send the photos" leaves the text open. Returns the half nobody is named for. */
function uncovered(findings: Finding[], answers: Answer[]): ContentPart | undefined {
  const clear = findings.filter((f) => f.label === 'confirmed');
  if (clear.length === 0) return undefined;
  const covered = new Set(
    clear.flatMap((f): ContentPart[] => {
      const named = partsCovered(f.evidence.quote);
      if (named.length > 0) return named;
      // "Meera will do it" is about whatever was asked.
      const about = answers.find((a) => `answer-${a.id}` === f.evidence.sourceId)?.about;
      return about === 'the text' ? ['text'] : about === 'the photos' ? ['photos'] : f.evidence.sourceId === 'message' ? [] : ['text', 'photos'];
    }),
  );
  // "I'll send the videos" names neither, so the text is still open.
  if (!covered.has('text')) return 'text';
  return covered.has('photos') ? undefined : 'photos';
}

function decide(entries: Entry[], answers: Answer[], allPicks: Pick[] = []): DecisionState[] {
  return DECISIONS.map(({ id, name }) => {
    let own = entries.filter((e) => e.finding.decision === id);
    let replaced: Entry[] = [];
    for (const answer of answers.filter((a) => a.decision === id)) {
      const reply = readAnswer(answer);
      const topics = new Set(reply.map((e) => e.finding.topic));
      const settled = reply.some((e) => e.finding.label === 'confirmed');
      // An answer about the blog says nothing about the shop.
      const current = markConflicts(own);
      const superseded = (e: Entry, i: number) =>
        current[i]!.label === 'unclear' &&
        (id !== 'features' || topics.has(e.finding.topic) || (e.finding.topic === 'features' && settled));
      const gone = own.filter(superseded);
      replaced = [...replaced, ...gone];
      own = [...reply, ...own.filter((e) => !gone.includes(e))];
    }

    // A tap replaces what the client wrote about the same thing. It never becomes a quote.
    const picks = allPicks.filter((p) => p.decision === id);
    const checked = markConflicts(own);
    const tapped = own.filter((e, i) =>
      id === 'features' ? picks.some((p) => p.about === e.finding.topic) : picks.length > 0 && checked[i]!.label === 'unclear');
    replaced = [...replaced, ...tapped];
    own = own.filter((e) => !tapped.includes(e));

    let findings = markConflicts(own);
    const isPartial = (f: Finding) => f.label === 'confirmed' && !!f.partial;
    // Once pages are discussed, a bare "website" adds nothing.
    if (findings.some((f) => !isPartial(f))) findings = findings.filter((f) => !isPartial(f));
    else findings = findings.slice(0, 1);
    const open = id === 'content' ? uncovered(findings, answers) : undefined;
    const label = open || findings.some((f) => f.label === 'unclear')
      ? 'unclear'
      : findings.some((f) => f.label === 'confirmed' && !f.ruledOut && !f.partial)
        ? 'confirmed'
        : picks.some(isIn) ? 'picked' : 'missing';
    return { id, name, label, findings, picks, ...(open && { open }), replaced: replaced.map((e) => e.finding) };
  });
}

export function analyse(text: string, answers: Answer[] = [], picks: Pick[] = []): Analysis {
  const source: Source = { id: 'message', text };
  const readable = looksEnglish(text);
  const { sentences, entries } = readAll(source, (s) => 
    readable ? candidatesIn(source, s, DETECTORS).map((c) => ({ ...c, context: { ...c.context, mustBeAsked: c.decision === 'features' } })) : [],
  );
  const findings = decide(entries, [])
    .flatMap((d) => d.findings)
    .sort((a, b) => a.evidence.start - b.evidence.start);
  return {
    source,
    readable,
    findings,
    sentences: sentences.map((s) => ({ start: s.start, end: s.end, used: findings.some((f) => overlaps(f.evidence, s)) })),
    answers,
    picks,
    decisions: decide(entries, answers, picks),
  };
}
