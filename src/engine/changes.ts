import { readContext, readSentences } from './context';
import { clientItems, compare, mentionsIn, type Support } from './guess';
import type { Span } from './split';
import type { Analysis } from './types';

/** What a later message does to things the client already said. */
export type Effect = 'changed' | 'added' | 'dropped' | 'same';
/** `open` means they asked or wondered about it, so it isn't agreed yet. */
export type Change = Span & { quote: string; topic: string; effect: Effect; open?: true; before?: Support };

export const EFFECTS: { id: Effect; name: string }[] = [
  { id: 'changed', name: 'Changed' },
  { id: 'added', name: 'New' },
  { id: 'dropped', name: 'Not wanted' },
  { id: 'same', name: 'Same as before' },
];

/** Compares a later message with the client's earlier words. It only finds things it has a rule for. */
export function changesIn(later: string, a: Analysis): Change[] {
  const items = clientItems(a);
  const sentences = readSentences(later);
  const out: Change[] = [];
  for (const m of mentionsIn(later, 'client')) {
    const sentence = sentences.find((s) => s.start <= m.start && s.end >= m.start);
    if (!sentence) continue;
    const context = readContext(later, sentence, m, {
      ownsPossession: m.kind === 'domain', ownsNegation: m.kind === 'domain', mustBeAsked: ['feature', 'service', 'other'].includes(m.kind),
    });
    const refused = context.kind === 'refused';
    const { result, support } = compare(m, refused, items);
    const effect: Effect = result === 'match' ? 'same' : refused ? 'dropped' : result === 'different' ? 'changed' : 'added';
    out.push({
      start: m.start, end: m.end, quote: later.slice(m.start, m.end), topic: m.topic, effect,
      ...(context.kind === 'doubt' && effect !== 'same' && { open: true as const }), ...(support && { before: support }),
    });
  }
  return out;
}

/** A reply that repeats the changes back, so nobody agrees to extra work by accident. */
export function changeReply(changes: Change[]): string {
  const line = (c: Change) => `- “${c.quote}”${c.before ? ` (before: ${c.before.picked ? `you picked ${c.before.quote}` : `“${c.before.quote}”`})` : ''}`;
  const parts = EFFECTS.filter((e) => e.id !== 'same').flatMap(({ id, name }) => {
    const group = changes.filter((c) => c.effect === id);
    return group.length ? [`${name}:\n${group.map(line).join('\n')}`] : [];
  });
  return `Thanks for the message. Before I change anything, here is what I think is different from what we had:\n\n${parts.join('\n\n')}\n\nIs that right? Once you confirm, I’ll tell you if it affects the price or the date.`;
}

/** Written for this app, to follow the bakery sample. */
export const SAMPLE_LATER = 'Hi again! We need 8 pages now. We also want an online shop, and no blog after all. It still has to be live by 15 January.';
