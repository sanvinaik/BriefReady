import type { Pick } from './types';

/** Our wording, not the client's, which is why a tap is never shown as a quote. */
export const STYLES = [
  { id: 'airy', name: 'Light and simple' },
  { id: 'bold', name: 'Big and bold' },
  { id: 'classic', name: 'Warm and traditional' },
] as const;
export type StyleId = (typeof STYLES)[number]['id'];
export const TIMES = [
  { id: 'now', name: 'Now' },
  { id: 'later', name: 'Later' },
  { id: 'no', name: 'No' },
] as const;
export const CHOICES = ['now', 'later', 'no', 'airy', 'bold', 'classic'] as const;
export type Choice = (typeof CHOICES)[number];

export const isStyle = (c: string): c is StyleId => STYLES.some((s) => s.id === c);
export const choiceName = (c: Choice) => [...STYLES, ...TIMES].find((x) => x.id === c)!.name;
/** Later and No both settle the question, but neither adds anything to the site. */
export const isIn = (p: Pick) => p.choice !== 'later' && p.choice !== 'no';
export const pickText = (p: Pick) => (isStyle(p.choice) ? choiceName(p.choice) : p.about ?? choiceName(p.choice));
