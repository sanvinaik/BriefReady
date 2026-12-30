import { readContext, type ContextOptions, type Sentence } from './context';
import type { Span } from './split';
import type { DecisionId, Evidence, Finding, ReasonCode, RuleId, Source, Why } from './types';

export type Candidate = {
  decision: DecisionId;
  topic: string;
  evidence: Evidence;
  sentence: Sentence;
  reason?: ReasonCode;
  partial?: true;
  /** A plain "no" to "should that be part of this project?" */
  refusal?: true;
  /** A plain "yes" to a question that "yes" settles. */
  agreement?: true;
  value?: string;
  context: ContextOptions;
};

export const findingId = (decision: DecisionId, e: Evidence) =>
  `${e.sourceId === 'message' ? '' : `${e.sourceId}/`}${decision}:${e.start}:${e.end}`;

export const quoteMatches = (source: Source, e: Evidence) =>
  e.sourceId === source.id &&
  Number.isInteger(e.start) &&
  Number.isInteger(e.end) &&
  e.start >= 0 &&
  e.end > e.start &&
  e.end <= source.text.length &&
  e.quote.trim().length > 0 &&
  source.text.slice(e.start, e.end) === e.quote;

/**
 * The only place a finding gets its label. A quote that isn't in the message,
 * character for character, is thrown out. A quote that is there can still only be
 * confirmed when the words around it agree.
 */
export function finalCheck(source: Source, c: Candidate): Finding | null {
  if (!quoteMatches(source, c.evidence)) return null;
  const cite = (s: Span | undefined): Evidence | undefined =>
    s && { sourceId: source.id, start: s.start, end: s.end, quote: source.text.slice(s.start, s.end) };
  const why = (rule: RuleId, trigger?: Span): Why => {
    const cited = cite(trigger);
    return { rule, detail: c.evidence, ...(cited && { trigger: cited }) };
  };
  const base = {
    id: findingId(c.decision, c.evidence),
    decision: c.decision,
    topic: c.topic,
    evidence: c.evidence,
  };
  if (c.reason) return { ...base, label: 'unclear', reason: c.reason, why: why('wording', c.evidence) };

  const context = readContext(source.text, c.sentence, c.evidence, c.context);
  const because = why(context.rule, context.trigger);
  if (context.kind === 'doubt') return { ...base, label: 'unclear', reason: context.reason, why: because };
  if (context.kind === 'refused') {
    // "No blog" is a clear answer. "Not 5 pages" only rules one answer out.
    return c.decision === 'features'
      ? { ...base, label: 'confirmed', ruledOut: true, why: because }
      : { ...base, label: 'unclear', reason: 'weak-refusal', why: why('mixed-refusal', context.trigger) };
  }
  if (c.refusal) return { ...base, label: 'confirmed', ruledOut: true, why: why('said-no', c.evidence) };
  return { ...base, label: 'confirmed', ...(c.partial && { partial: true }), why: c.agreement ? why('said-yes', c.evidence) : because };
}
