export const FORMATS = ['email', 'chat', 'list'] as const;
export type Format = (typeof FORMATS)[number];

/** The wording around the questions never mentions a price, a date or a promise. */
export function compose(questions: string[], format: Format): string {
  const list = questions.map((q, i) => `${i + 1}. ${q}`).join('\n');
  const one = questions.length === 1;
  switch (format) {
    case 'list': return list;
    case 'chat':
      return `Hi! Thanks for the details about the website.\n${one ? 'One quick question' : 'A few quick questions'} before we start:\n\n${list}\n\nThanks!`;
    case 'email':
      return `Subject: ${one ? 'A question' : 'A few questions'} about your website\n\nHi,\n\nThank you for the details about the website. Before we start, I’d like to check ${one ? 'one thing' : 'a few things'} with you:\n\n${list}\n\nA short reply to each is plenty.\n\nThank you`;
  }
}
