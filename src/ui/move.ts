import { flushSync } from 'react-dom';

export type Move = 'next' | 'back' | 'open' | 'home' | 'update';

let latest: ViewTransition | null = null;

/** Changes the screen with a transition that shows where you went. Without support, or with reduced motion, it just changes. */
export function move(kind: Move, update: () => void, after?: () => void) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    flushSync(update);
    after?.();
    return;
  }
  const root = document.documentElement;
  root.dataset.move = kind;
  const t = document.startViewTransition(() => { flushSync(update); after?.(); });
  latest = t;
  // A second move cuts the first one short, which isn't an error.
  t.ready.catch(() => {});
  t.finished.catch(() => {}).then(() => { if (latest === t) { latest = null; delete root.dataset.move; } });
}
