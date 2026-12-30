export type Span = { start: number; end: number };

const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });

function trim(text: string, start: number, end: number): Span | null {
  while (start < end && /\s/.test(text[start]!)) start++;
  while (end > start && /\s/.test(text[end - 1]!)) end--;
  return start < end ? { start, end } : null;
}

/** Sentences with their positions in the original text. A new line always ends a sentence. */
export function sentences(text: string): Span[] {
  const out: Span[] = [];
  for (const line of text.matchAll(/[^\r\n]+/g)) {
    for (const s of segmenter.segment(line[0])) {
      const start = line.index + s.index;
      const span = trim(text, start, start + s.segment.length);
      if (span) out.push(span);
    }
  }
  return out;
}

// A comma inside a number ("40,000") is not a break.
const BREAK =
  /,(?!\d)|[;:!?()]|\s[-\u2013\u2014]\s|\u2014|\s(?=(?:but|although|though|however|whereas)\b)|\s(?=(?:and|so|then)\s+(?:i|we|they|you|it|please|maybe|perhaps|possibly|no|not|don['\u2019]?t|skip|definitely)\b)/gi;

/** Splits one sentence into the small parts that a "maybe" or a "no" can apply to. */
export function clauses(text: string, sentence: Span): Span[] {
  const body = text.slice(sentence.start, sentence.end);
  const out: Span[] = [];
  let from = 0;
  const push = (a: number, b: number) => {
    const span = trim(text, sentence.start + a, sentence.start + b);
    while (span && span.end > span.start + 1 && text[span.end - 1] === '.') span.end--;
    if (span) out.push(span);
  };
  for (const m of body.matchAll(BREAK)) {
    push(from, m.index);
    from = m.index + m[0].length;
  }
  push(from, body.length);
  return out;
}
