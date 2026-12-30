import type { Analysis } from './types';

export type FollowUp = { id: string; topic: string; text: string };

const LISTS: Record<string, string[]> = {
  shop: [
    'How many products will you sell?',
    'Do you have photos and descriptions for each product?',
    'How should customers pay, and how will delivery and returns work?',
  ],
  bookings: ['What can people book, and who will manage the calendar?', 'What should happen when someone cancels a booking?'],
  logins: ['Who can sign up, and what will members see?', 'How should people get back in if they forget their password?'],
  blog: ['Who will write the blog, and how often?', 'Should readers be able to leave comments?'],
  form: ['Where should messages from the contact form go, and what should it ask for?'],
  languages: ['Who will translate the site, and should every page be translated?'],
};

const BY_TOPIC: Record<string, keyof typeof LISTS> = {
  'an online shop': 'shop', 'a shop': 'shop', bookings: 'bookings', logins: 'logins', 'a blog': 'blog', 'a contact form': 'form',
};

const SEVERAL = /\b(?:and|&)\b|,|\btranslat/i;

/** Extra questions, only for things the client has clearly asked for. "Maybe a shop" gets none. */
export function followUps(a: Analysis): FollowUp[] {
  const wanted = a.decisions.flatMap((d) => d.findings).filter((f) => f.label === 'confirmed' && !f.ruledOut);
  const lists = new Map<string, string>();
  for (const p of a.picks) {
    const key = p.choice === 'now' && p.about ? BY_TOPIC[p.about] : undefined;
    if (key) lists.set(key, p.about!);
  }
  for (const f of wanted) {
    const key = f.decision === 'languages' ? (SEVERAL.test(f.evidence.quote) ? 'languages' : undefined) : BY_TOPIC[f.topic];
    if (key && !lists.has(key)) lists.set(key, key === 'languages' ? `“${f.evidence.quote}”` : f.topic);
  }
  return [...lists].flatMap(([key, topic]) => LISTS[key]!.map((text, i) => ({ id: `${key}-${i + 1}`, topic, text })));
}
