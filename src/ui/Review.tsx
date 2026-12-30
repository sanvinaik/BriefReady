import { explain, filledIn, type Edits } from '../engine/outputs';
import type { Analysis, DecisionState, Label } from '../engine/types';
import type { Tab } from '../session';
import { Caret } from './Paste';

type Props = { analysis: Analysis; edits: Edits; active: string | null; onPick: (id: string) => void; onTab: (t: Tab) => void };

const GROUPS: { label: Label; name: string }[] = [
  { label: 'confirmed', name: 'Confirmed' },
  { label: 'unclear', name: 'Unclear' },
  { label: 'missing', name: 'Missing' },
];

export function Review({ analysis, edits, active, onPick, onTab }: Props) {
  const open = analysis.decisions.filter((d) => !filledIn(edits, d.id));
  const nothing = !analysis.decisions.some((d) => d.label === 'confirmed');
  const mine = analysis.decisions.filter((d) => filledIn(edits, d.id));

  return (
    <>
      {!analysis.readable && (
        <div className="notice" role="status">
          <h2>This doesn’t look like English</h2>
          <p>BriefReady only reads English, so it hasn’t guessed at anything. You can still use the questions and fill in the brief yourself.</p>
          <button className="secondary" onClick={() => onTab('questions')}>Go to the questions</button>
        </div>
      )}
      {analysis.readable && nothing && (
        <div className="notice" role="status">
          <h2>Nothing is settled yet</h2>
          <p>The message doesn’t confirm any of the 13 decisions, so start with the questions.</p>
          <button className="secondary" onClick={() => onTab('questions')}>Go to the questions</button>
        </div>
      )}
      {GROUPS.map(({ label, name }) => {
        const group = open.filter((d) => d.label === label);
        if (group.length === 0) return null;
        const silent = group.filter((d) => d.findings.length === 0);
        const spoken = group.filter((d) => d.findings.length > 0);
        return (
          <section className="group" key={label} aria-labelledby={`g-${label}`}>
            <h2 id={`g-${label}`}>
              {label === 'missing' ? <><Caret /><span className="t-missing">{name}</span></> : <span className={`mark ${label}`}>{name}</span>}
            </h2>
            <div className="rows">
              {spoken.map((d) => <Row key={d.id} d={d} active={active} onPick={onPick} />)}
              {silent.length > 0 && (
                <ul className="silent">{silent.map((d) => <li key={d.id}>{d.name}</li>)}</ul>
              )}
            </div>
          </section>
        );
      })}
      {mine.length > 0 && (
        <section className="group" aria-labelledby="g-you">
          <h2 id="g-you">Filled in by you</h2>
          <div className="rows">
            {mine.map((d) => (
              <div className="finding" key={d.id}><h3>{d.name}</h3><p>{edits[d.id]}</p></div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

/** With one quote directly above, repeating it in the reason is noise. */
function shortReason(d: DecisionState): string {
  const full = explain(d);
  if (d.findings.length !== 1) return full;
  const rest = full.replace(`“${d.findings[0]!.evidence.quote}” `, '');
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

function Row({ d, active, onPick }: { d: DecisionState; active: string | null; onPick: (id: string) => void }) {
  return (
    <div className="finding">
      <h3>{d.name}</h3>
      <div>
        {d.findings.map((f) => (
          <button
            key={f.id} data-row={f.id} aria-pressed={active === f.id}
            className={`quote${active === f.id ? ` active ${f.label}` : ''}`} onClick={() => onPick(f.id)}
          >
            “{f.evidence.quote}”
            {f.label === 'confirmed' && f.ruledOut && <small>Left out</small>}
            {f.label === 'confirmed' && !f.ruledOut && d.label === 'unclear' && <small>Clear on its own</small>}
          </button>
        ))}
        {d.label !== 'confirmed' && <p className="why">{shortReason(d)}</p>}
      </div>
    </div>
  );
}
