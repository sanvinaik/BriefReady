import type { Finding, ReasonCode } from './types';

const WORDING: Partial<Record<ReasonCode, string>> = {
  vague: 'This wording can mean different things to different people.',
  'relative-date': 'This depends on the day it was written, so it isn’t an exact date.',
  'ambiguous-date': 'Day and month could be either way round.',
  approximate: 'This is a rough figure, so the exact one is still open.',
  incomplete: 'This says something is missing, but not who will provide it.',
  'other-subject': 'The rest of the sentence suggests this may be about something else.',
};

/** Turns the rule and trigger that finalCheck recorded into one or two plain sentences. */
export function whyLabel(f: Finding): string {
  const { rule, detail, trigger } = f.why;
  const word = `“${trigger?.quote ?? ''}”`;
  const thing = `“${detail.quote}”`;
  switch (rule) {
    case 'exact': return `${thing} is stated plainly, and nothing around it shows doubt.`;
    case 'asked': return `${word} shows the client is asking for ${thing}.`;
    case 'listed': return `${thing} stands on its own in a list of what the client wants.`;
    case 'refused': return `${word} clearly rules out ${thing}.`;
    case 'said-yes': return `The client was asked directly and said ${word}.`;
    case 'said-no': return `The client was asked directly and said ${word}.`;
    case 'doubt': return `${word} shows the client hasn’t decided, so ${thing} can’t be confirmed.`;
    case 'taken-back': return `The next sentence, ${word}, takes ${thing} back.`;
    case 'question': return `The client is asking about ${thing}, not deciding on it.`;
    case 'elsewhere': return `${word} suggests ${thing} is about something that already exists, or belongs to someone else.`;
    case 'hearsay': return `${word} makes this someone’s opinion, not the client’s decision.`;
    case 'mixed-refusal': return `${word} turns ${thing} into something other than a clear yes or no.`;
    case 'not-asked': return `${thing} is mentioned, but nothing in the sentence asks for it.`;
    case 'conflict': return `The client also wrote ${word}. Only they can say which is right.`;
    case 'unreadable': return 'None of the rules could read this as a clear answer.';
    case 'wording': return (f.label === 'unclear' && WORDING[f.reason]) || 'This wording is never treated as a decision.';
  }
}
