import { useDeferredValue, useMemo } from 'react';
import { analyse } from '../engine/analyse';
import type { Label } from '../engine/types';

const LONGEST = 20_000;

/** One mark for each of the 13 decisions, filling in as the message is typed. */
export function SoFar({ text }: { text: string }) {
  const later = useDeferredValue(text);
  const decisions = useMemo(() => (later.trim() && later.length <= LONGEST ? analyse(later).decisions : []), [later]);
  if (decisions.length === 0) return null;
  const n = (l: Label) => decisions.filter((d) => d.label === l).length;
  return (
    <div className="so-far">
      <span className="pips" aria-hidden="true">{decisions.map((d) => <i key={d.id} className={d.label} title={d.name} />)}</span>
      <p>So far: <b className="t-confirmed">{n('confirmed')} clear</b>, <b className="t-unclear">{n('unclear')} unclear</b>, <b className="t-missing">{n('missing')} not mentioned</b></p>
    </div>
  );
}
