import { NUM, N, pageCount } from './detect';
import { filledIn, type Edits } from './outputs';
import { choiceName, isStyle, type StyleId } from './picks';
import type { Analysis, DecisionId, DecisionState } from './types';

/** solid = decided, dashed = the client was unclear, blank = nobody has said. */
export type Shape = 'solid' | 'dashed' | 'blank';
export type Part = { topic: string; shape: Shape };
export type Picture = {
  pages: { shape: Shape; count?: number; names: string[]; versions: number[] };
  blog?: Shape;
  features: Part[];
  look: { shape: Shape; style?: StyleId };
  text: Shape;
  photos: Shape;
  /** Decisions with no obvious place on a page. */
  others: { id: DecisionId; name: string; shape: Shape }[];
  /** The whole picture in words, for people who can't see it. */
  words: string[];
};

const MAX_TABS = 10;
const OFF_PAGE: DecisionId[] = ['deadline', 'budget', 'hosting', 'devices', 'languages', 'accessibility', 'services', 'upkeep', 'finished'];
const SAY: Record<Shape, string> = { solid: 'decided', dashed: 'unclear', blank: 'not mentioned' };

const listed = (quote: string) =>
  quote.replace(/\bpages?\b/gi, '').split(/\s*(?:,\s*(?:and|&)?|\band\b|&|\+)\s*/i).map((x) => x.trim().replace(/^(?:an?|the) /i, '')).filter(Boolean);
const countIn = (text: string) => (new RegExp(`\\b(?:${N})\\b`, 'i').test(text) ? Number(pageCount(text)) : undefined);

/** Draws only what is known. Anything without a source stays blank, including page names. */
export function picture(a: Analysis, edits: Edits): Picture {
  const get = (id: DecisionId) => a.decisions.find((d) => d.id === id)!;
  const shape = (d: DecisionState): Shape =>
    filledIn(edits, d.id) || d.label === 'confirmed' || d.label === 'picked' ? 'solid' : d.label === 'unclear' ? 'dashed' : 'blank';

  const scope = get('scope');
  const names = new Set<string>();
  const counts = new Set<number>();
  const said = filledIn(edits, 'scope') ? [{ text: edits.scope!, numbered: /\bpages?\b/i.test(edits.scope!) || edits.scope!.trim().toLowerCase() in NUM }] : scope.findings
    .filter((f) => !(f.label === 'confirmed' && f.partial))
    .map((f) => ({ text: f.evidence.quote, numbered: f.topic === 'the number of pages', named: f.topic === 'the pages' }));
  for (const s of said) {
    const n = s.numbered ? countIn(s.text) ?? (/landing/i.test(s.text) ? 1 : undefined) : undefined;
    if (n) counts.add(Math.min(n, 99));
    if ('named' in s && s.named) for (const x of listed(s.text)) names.add(x);
  }
  const versions = [...counts];
  const pages: Picture['pages'] = {
    shape: shape(scope),
    names: [...names].slice(0, MAX_TABS),
    versions: versions.map((n) => Math.min(n, MAX_TABS)),
    ...(versions.length === 1 && { count: versions[0] }),
  };

  const f = get('features');
  const parts = new Map<string, Shape>();
  for (const x of f.findings) {
    if (x.label === 'unclear') parts.set(x.topic, 'dashed');
    else if (!x.ruledOut) parts.set(x.topic, 'solid');
  }
  for (const p of f.picks) if (p.choice === 'now' && p.about) parts.set(p.about, 'solid');
  if (filledIn(edits, 'features')) {
    parts.clear();
    parts.set('as you wrote it', 'solid');
  }
  const blog = parts.get('a blog');
  parts.delete('a blog');
  const features = [...parts].map(([topic, s]) => ({ topic: topic === 'features' ? 'something vague' : topic, shape: s }));
  if (features.length === 0 && !blog) features.push({ topic: 'features', shape: 'blank' });

  const content = get('content');
  const half = (part: 'text' | 'photos'): Shape => (shape(content) === 'dashed' && content.open ? (content.open === part ? 'blank' : 'solid') : shape(content));
  const branding = get('branding');
  const picked = branding.picks.find((p) => isStyle(p.choice))?.choice;
  const look = { shape: shape(branding), ...(picked && isStyle(picked) && !filledIn(edits, 'branding') && { style: picked }) };
  const others = OFF_PAGE.map((id) => ({ id, name: get(id).name, shape: shape(get(id)) }));

  const pageWords = pages.names.length ? pages.names.join(', ') : versions.length ? `${versions.join(' or ')} pages, no names given` : '';
  const text = half('text');
  const photos = half('photos');
  return {
    pages, ...(blog && { blog }), features, look, text, photos, others,
    words: [
      `Pages: ${pageWords ? `${pageWords}, ` : ''}${SAY[pages.shape]}`,
      ...(blog ? [`Blog: ${SAY[blog]}`] : []),
      ...features.map((x) => (x.topic === 'features' ? `Features: ${SAY[x.shape]}` : `Feature, ${x.topic}: ${SAY[x.shape]}`)),
      `Look: ${look.style ? `${choiceName(look.style)}, ` : ''}${SAY[look.shape]}`,
      `Text: ${SAY[text]}`, `Photos: ${SAY[photos]}`,
      ...others.map((o) => `${o.name}: ${SAY[o.shape]}`),
    ],
  };
}
