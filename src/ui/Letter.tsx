import type { CSSProperties, ReactNode } from 'react';
import { filledIn, type Edits } from '../engine/outputs';
import type { Analysis, Evidence, Finding } from '../engine/types';
import { Caret } from './Paste';

type Props = { analysis: Analysis; edits: Edits; active: string | null; onPick: (id: string) => void };

const describe = (f: Finding) => (f.label === 'unclear' ? 'unclear' : f.ruledOut ? 'ruled out' : 'clear');

export function Letter({ analysis, edits, active, onPick }: Props) {
  const text = analysis.source.text;
  // Outer phrases first, so a phrase inside another can be drawn inside it.
  const sorted = [...analysis.findings].sort((a, b) => a.evidence.start - b.evidence.start || b.evidence.end - a.evidence.end);
  let order = 0;
  const settled = new Set(analysis.decisions.filter((d) => d.label === 'confirmed' || d.label === 'picked' || d.picks.length > 0 || filledIn(edits, d.id)).flatMap((d) => d.replaced.map((f) => f.id)));

  // The words that decided the selected label, wherever they sit.
  const why = analysis.findings.find((f) => f.id === active)?.why;
  const triggers = [why?.trigger].filter((e): e is Evidence => e?.sourceId === 'message');
  const plain = (from: number, to: number): ReactNode[] => {
    const out: ReactNode[] = [];
    let at = from;
    for (const t of triggers) {
      const [start, end] = [Math.max(t.start, at), Math.min(t.end, to)];
      if (end <= start) continue;
      out.push(text.slice(at, start), <mark key={`why-${start}`} className="trigger">{text.slice(start, end)}</mark>);
      at = end;
    }
    out.push(text.slice(at, to));
    return out;
  };

  // React writes every slice as text, so pasted HTML is shown and never run.
  const draw = (from: number, to: number, inside: Finding[]): ReactNode[] => {
    const out: ReactNode[] = [];
    let at = from;
    let rest = inside;
    while (rest.length > 0) {
      const [f, ...others] = rest as [Finding, ...Finding[]];
      const start = Math.max(f.evidence.start, at);
      const end = Math.min(f.evidence.end, to);
      if (end <= start) { rest = others; continue; }
      out.push(...plain(at, start));
      const style = { '--i': order++ } as CSSProperties;
      out.push(
        <span
          key={f.id} data-phrase={f.id} role="button" tabIndex={0} style={style}
          className={`mark ${f.label}${f.label === 'confirmed' && f.ruledOut ? ' out' : ''}${settled.has(f.id) ? ' settled' : ''}${active === f.id ? ' active' : ''}`}
          aria-label={`${f.evidence.quote}: ${settled.has(f.id) ? 'settled by an answer' : describe(f)}`} aria-pressed={active === f.id}
          onClick={(e) => { e.stopPropagation(); if (!getSelection()?.toString()) onPick(f.id); }}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onPick(f.id); } }}
        >
          {draw(start, end, others.filter((o) => o.evidence.start < end))}
        </span>,
      );
      at = end;
      rest = others.filter((o) => o.evidence.end > end);
    }
    out.push(...plain(at, to));
    return out;
  };

  const missing = analysis.decisions.filter((d) => d.label === 'missing' && d.findings.length + d.replaced.length + d.picks.length === 0 && !filledIn(edits, d.id));

  return (
    <article className="sheet letter">
      <div className="words" key={text}>{draw(0, text.length, sorted)}</div>
      {analysis.readable && missing.length > 0 && (
        <div className="margin-notes">
          <Caret />
          <p><strong>Not mentioned:</strong> {missing.map((d) => d.name.toLowerCase()).join(', ')}</p>
        </div>
      )}
    </article>
  );
}
