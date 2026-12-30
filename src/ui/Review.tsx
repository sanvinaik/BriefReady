import { useState } from 'react';
import { askedFor, clippings, explain, filledIn, unusedSentences, type Edits } from '../engine/outputs';
import type { Analysis, DecisionId, DecisionState, Label } from '../engine/types';
import type { Tab } from '../session';
import { Caret } from './Paste';

type Props = { analysis: Analysis; edits: Edits; active: string | null; onPick: (id: string) => void; onTab: (t: Tab) => void; onEdit: (id: DecisionId, text: string) => void };

const GROUPS: { label: Label; name: string }[] = [
  { label: 'confirmed', name: 'Confirmed' },
  { label: 'unclear', name: 'Unclear' },
  { label: 'missing', name: 'Missing' },
];

export function Review({ analysis, edits, active, onPick, onTab, onEdit }: Props) {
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
              {spoken.map((d) => <Row key={d.id} a={analysis} d={d} active={active} onPick={onPick} />)}
              {silent.length > 0 && (
                <ul className="silent">{silent.map((d) => <li key={d.id}>{d.name}</li>)}</ul>
              )}
            </div>
          </section>
        );
      })}
      <Unused analysis={analysis} edits={edits} onEdit={onEdit} />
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

function Row({ a, d, active, onPick }: { a: Analysis; d: DecisionState; active: string | null; onPick: (id: string) => void }) {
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
            {askedFor(a, f) && <small className="asked">Answer to “{askedFor(a, f)}”</small>}
            {f.label === 'confirmed' && !f.ruledOut && d.label === 'unclear' && <small>Clear on its own</small>}
          </button>
        ))}
        {d.replaced.map((f) => (
          <button key={f.id} data-row={f.id} aria-pressed={active === f.id} className={`quote before${active === f.id ? ' active unclear' : ''}`} onClick={() => onPick(f.id)}>
            <small>Before:</small> “{f.evidence.quote}”
          </button>
        ))}
        {d.label !== 'confirmed' && <p className="why">{shortReason(d)}</p>}
      </div>
    </div>
  );
}

/** The other half of an honest reading: what the rules saw and did nothing with. */
function Unused({ analysis, edits, onEdit }: Pick<Props, 'analysis' | 'edits' | 'onEdit'>) {
  const rest = unusedSentences(analysis);
  if (rest.length === 0) return null;
  return (
    <section className="group" aria-labelledby="g-unused">
      <h2 id="g-unused">Not used in this brief</h2>
      <p className="why">These sentences didn’t settle anything. If one matters, add it to a field.</p>
      <ul className="unused">
        {rest.map((text, i) => <UnusedSentence key={i} text={text} analysis={analysis} edits={edits} onEdit={onEdit} />)}
      </ul>
    </section>
  );
}

function UnusedSentence({ text, analysis, edits, onEdit }: { text: string } & Pick<Props, 'analysis' | 'edits' | 'onEdit'>) {
  const [added, setAdded] = useState('');
  const home = analysis.decisions.find((d) => edits[d.id]?.includes(text));
  const add = (id: string) => {
    const d = analysis.decisions.find((x) => x.id === id);
    if (!d) return;
    // Keep whatever the field already says, and put the sentence after it.
    const before = edits[d.id] ?? clippings(d).map((f) => f.evidence.quote).join(', ');
    onEdit(d.id, before ? `${before}. ${text}` : text);
    setAdded(`Added to ${d.name}`);
  };
  return (
    <li>
      <p className="client">{text}</p>
      {home ? <small>In {home.name}</small> : (
        <select aria-label={`Add “${text}” to a field`} value="" onChange={(e) => add(e.target.value)}>
          <option value="">Add to…</option>
          {analysis.decisions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      )}
      <span className="sr" role="status">{home && added}</span>
    </li>
  );
}
