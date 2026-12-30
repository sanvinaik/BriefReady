import type { Choice } from './picks';

export const DECISIONS = [
  { id: 'scope', name: 'Pages and scope', question: 'Which pages do you need?' },
  { id: 'features', name: 'Main features', question: 'What should visitors be able to do on the site?' },
  { id: 'content', name: 'Content', question: 'Who will provide the text and photos?' },
  { id: 'branding', name: 'Branding', question: 'Can you share two or three sites you like the look of?' },
  { id: 'deadline', name: 'Deadline', question: 'When does it need to be live?' },
  { id: 'budget', name: 'Budget', question: 'What budget have you set aside for this?' },
  { id: 'hosting', name: 'Hosting and domain', question: 'Do you already have a domain and hosting?' },
  { id: 'devices', name: 'Devices', question: 'Will most visitors use a phone or a computer?' },
  { id: 'languages', name: 'Languages', question: 'Which languages should the site be in?' },
  { id: 'accessibility', name: 'Accessibility', question: 'Are there accessibility standards the site must meet?' },
  { id: 'services', name: 'Other services', question: 'Does it need to connect to anything you already use?' },
  { id: 'upkeep', name: 'Upkeep', question: 'Who will update the site after launch?' },
  { id: 'finished', name: 'What counts as finished', question: 'How will you decide the site is done?' },
] as const;

export type DecisionId = (typeof DECISIONS)[number]['id'];
/** Only finalCheck can lead to "confirmed". "picked" means the client tapped an option we wrote. */
export type Label = 'confirmed' | 'picked' | 'unclear' | 'missing';

/** A clipping: where a phrase sits in the client's message, and what it says there. */
export type Evidence = { sourceId: string; start: number; end: number; quote: string };

export type ReasonCode =
  | 'vague'
  | 'undecided'
  | 'question'
  | 'elsewhere'
  | 'relative-date'
  | 'ambiguous-date'
  | 'approximate'
  | 'weak-refusal'
  | 'conflict'
  | 'other-subject'
  | 'incomplete'
  | 'changed'
  | 'unread';

/** Which rule decided a label. The words for each live in why.ts. */
export type RuleId =
  | 'exact' | 'asked' | 'listed' | 'refused' | 'said-yes' | 'said-no'
  | 'doubt' | 'taken-back' | 'question' | 'elsewhere' | 'hearsay' | 'mixed-refusal' | 'not-asked' | 'wording' | 'conflict' | 'unreadable';

/** `detail` is the phrase that was judged; `trigger` is the wording nearby that decided it. */
export type Why = { rule: RuleId; detail: Evidence; trigger?: Evidence };

/**
 * A confirmed finding has nowhere to put text written by the tool.
 * `partial` means the words are clear but don't settle the decision ("website" without pages).
 */
export type Finding = { id: string; decision: DecisionId; topic: string; evidence: Evidence; why: Why } & (
  | { label: 'confirmed'; ruledOut?: true; partial?: true }
  | { label: 'unclear'; reason: ReasonCode }
);

export type ContentPart = 'text' | 'photos';

export type DecisionState = {
  id: DecisionId;
  name: string;
  label: Label;
  findings: Finding[];
  /** For Content: the half nobody has been named for yet. */
  open?: ContentPart;
  picks: Pick[];
  /** What the client said before an answer took its place. */
  replaced: Finding[];
};

/**
 * `about` is the feature a question asks about; `yesNo` means a plain "yes" or "no" answers it.
 */
export type Question = { decision: DecisionId; text: string; why: string; about?: string; yesNo?: boolean };

/** A reply the client gave to one question. It's read by the same rules as the message. */
export type Answer = { id: string; decision: DecisionId; question: string; about?: string; yesNo?: boolean; text: string };

/** An option the client tapped. The wording is ours, so it's kept apart from quotes everywhere. */
export type Pick = { id: string; decision: DecisionId; question: string; about?: string; choice: Choice };

export type Source = { id: string; text: string };

export type Analysis = {
  source: Source;
  readable: boolean;
  /** Everything found in the message itself, whatever the answers say. */
  findings: Finding[];
  sentences: { start: number; end: number; used: boolean }[];
  answers: Answer[];
  picks: Pick[];
  decisions: DecisionState[];
};
