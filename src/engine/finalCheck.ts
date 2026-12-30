import { readContext, type ContextOptions, type Sentence } from './context';
import type { DecisionId, Evidence, Finding, ReasonCode, Source } from './types';

export type Candidate = {
  decision: DecisionId;
  topic: string;
  evidence: Evidence;
  sentence: Sentence;
  reason?: ReasonCode;
  partial?: true;
  /** A plain "no" to "should that be part of this project?" */
  refusal?: true;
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
  const base = {
    id: findingId(c.decision, c.evidence),
    decision: c.decision,
    topic: c.topic,
    evidence: c.evidence,
  };
  if (c.reason) return { ...base, label: 'unclear', reason: c.reason };

  const context = readContext(source.text, c.sentence, c.evidence, c.context);
  if (context.kind === 'doubt') return { ...base, label: 'unclear', reason: context.reason };
  if (context.kind === 'refused') {
    // "No blog" is a clear answer. "Not 5 pages" only rules one answer out.
    return c.decision === 'features'
      ? { ...base, label: 'confirmed', ruledOut: true }
      : { ...base, label: 'unclear', reason: 'weak-refusal' };
  }
  if (c.refusal) return { ...base, label: 'confirmed', ruledOut: true };
  return { ...base, label: 'confirmed', ...(c.partial && { partial: true }) };
}
