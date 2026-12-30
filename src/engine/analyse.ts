import { readSentences, type Sentence } from './context';
import { DETECTORS } from './detect';
import { finalCheck, quoteMatches, type Candidate } from './finalCheck';
import { looksEnglish } from './language';
import type { Span } from './split';
import { DECISIONS, type Analysis, type DecisionState, type Finding, type Source } from './types';

const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;
const LONGEST_CLIPPING = 70;

function candidatesIn(source: Source, sentence: Sentence): Candidate[] {
  const body = source.text.slice(sentence.start, sentence.end);
  const found: Candidate[] = [];
  for (const d of DETECTORS) {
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
  for (const c of found) {
    c.context.hasOwnDetail = (part) => found.some((f) => f !== c && overlaps(f.evidence, part));
  }
  return found;
}

/** Shows the doubt or refusal along with the detail: "Maybe a blog later" or "No blog", not "blog". */
function widen(source: Source, sentence: Sentence, f: Finding, all: Candidate[]): Finding {
  const needsContext =
    f.label === 'confirmed' ? f.ruledOut : ['undecided', 'weak-refusal', 'elsewhere', 'question'].includes(f.reason);
  if (!needsContext) return f;
  const part = sentence.parts.find((p) => p.start <= f.evidence.start && p.end >= f.evidence.end);
  if (!part || part.end - part.start > LONGEST_CLIPPING) return f;
  const crowded = all.some((c) => `${c.decision}:${c.evidence.start}:${c.evidence.end}` !== f.id && overlaps(c.evidence, part));
  if (crowded) return f;
  const joiner = source.text.slice(part.start, f.evidence.start).match(/^(?:and|but|so|then|although|though|however)\s+/i);
  const start = part.start + (joiner?.[0].length ?? 0);
  const evidence = { ...f.evidence, start, end: part.end, quote: source.text.slice(start, part.end) };
  return { ...f, id: `${f.decision}:${start}:${part.end}`, evidence };
}

/** Only the client can pick between "5 pages" and "8 pages", or "a blog" and "no blog". */
function markConflicts(entries: { finding: Finding; value?: string }[]): Finding[] {
  return entries.map(({ finding, value }) => {
    if (finding.label !== 'confirmed') return finding;
    const clash = entries.some(({ finding: other, value: otherValue }) => {
      if (other === finding || other.label !== 'confirmed' || other.decision !== finding.decision) return false;
      if (value !== undefined && otherValue !== undefined) return value !== otherValue;
      return other.topic === finding.topic && !!other.ruledOut !== !!finding.ruledOut;
    });
    if (!clash) return finding;
    const { id, decision, topic, evidence } = finding;
    return { id, decision, topic, evidence, label: 'unclear', reason: 'conflict' };
  });
}

function decide(findings: Finding[]): DecisionState[] {
  return DECISIONS.map(({ id, name }) => {
    let own = findings.filter((f) => f.decision === id);
    const isPartial = (f: Finding) => f.label === 'confirmed' && !!f.partial;
    // Once pages are discussed, a bare "website" adds nothing.
    if (own.some((f) => !isPartial(f))) own = own.filter((f) => !isPartial(f));
    else own = own.slice(0, 1);
    const label = own.some((f) => f.label === 'unclear')
      ? 'unclear'
      : own.some((f) => f.label === 'confirmed' && !f.ruledOut && !f.partial)
        ? 'confirmed'
        : 'missing';
    return { id, name, label, findings: own };
  });
}

export function analyse(text: string, sourceId = 'message'): Analysis {
  const source: Source = { id: sourceId, text };
  const readable = looksEnglish(text);
  const entries: { finding: Finding; value?: string }[] = [];
  if (readable) {
    for (const sentence of readSentences(text)) {
      const candidates = candidatesIn(source, sentence);
      for (const c of candidates) {
        const checked = finalCheck(source, c);
        if (!checked) continue;
        const finding = widen(source, sentence, checked, candidates);
        if (quoteMatches(source, finding.evidence)) entries.push({ finding, value: c.value });
      }
    }
  }
  const decisions = decide(markConflicts(entries));
  const findings = decisions.flatMap((d) => d.findings).sort((a, b) => a.evidence.start - b.evidence.start);
  return { source, readable, findings, decisions };
}
