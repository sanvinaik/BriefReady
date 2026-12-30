import { useEffect, useRef, useState } from 'react';
import { brief, briefText, ruledOut, type BriefLine, type Edits } from '../engine/outputs';
import type { Analysis, DecisionId } from '../engine/types';
import { CopyButton } from './CopyButton';

type Props = { analysis: Analysis; edits: Edits; onEdit: (id: DecisionId, text: string) => void };

export function Brief({ analysis, edits, onEdit }: Props) {
  const out = ruledOut(analysis);
  return (
    <>
      <div className="bar">
        <CopyButton label="Copy brief" text={() => briefText(analysis, edits, false)} />
        <CopyButton label="Copy as Markdown" text={() => briefText(analysis, edits, true)} secondary />
      </div>
      <div className="fields">
        {brief(analysis, edits).map((line) => <Field key={line.id} line={line} onEdit={onEdit} />)}
      </div>
      <section className="excluded" aria-labelledby="excluded">
        <h2 id="excluded">Not included</h2>
        {out.length > 0
          ? <ul>{out.map((f) => <li key={f.id}><q>{f.evidence.quote}</q><small className="t-confirmed">The client ruled out {f.topic}</small></li>)}</ul>
          : <p>Nothing yet. The client hasn’t clearly ruled anything out.</p>}
      </section>
    </>
  );
}

function Field({ line, onEdit }: { line: BriefLine; onEdit: Props['onEdit'] }) {
  const [draft, setDraft] = useState<string | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const editing = draft !== null;
  const wasEditing = useRef(false);

  useEffect(() => {
    if (editing) {
      input.current?.focus();
      input.current?.select();
    } else if (wasEditing.current) button.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  const start = () => setDraft(line.from === 'you' ? line.text : line.from === 'client' ? line.quotes.join(', ') : '');
  const finish = () => {
    // Saving the client's words unchanged isn't an edit.
    if (!(line.from === 'client' && draft === line.quotes.join(', '))) onEdit(line.id, draft ?? '');
    setDraft(null);
  };

  if (editing) {
    return (
      <form className="field editing" onSubmit={(e) => { e.preventDefault(); finish(); }}>
        <label htmlFor={`f-${line.id}`}>{line.name}</label>
        <div>
          <textarea
            id={`f-${line.id}`} ref={input} rows={2} value={draft} onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setDraft(null);
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); finish(); }
            }}
          />
          <div className="row">
            <button className="primary small" type="submit">Save</button>
            <button className="quiet" type="button" onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </div>
      </form>
    );
  }

  return (
    <div className="field">
      <h2>{line.name}</h2>
      <div>
        {line.from === 'client' && <>{line.quotes.map((x, i) => <p className="client" key={i}>“{x}”</p>)}<small className="t-confirmed">From the client</small></>}
        {line.from === 'you' && <><p>{line.text}</p><small><strong>Edited by you</strong></small></>}
        {line.from === 'open' && <><p className="tbc">To be confirmed</p><small>{line.note}</small></>}
      </div>
      <div className="field-actions">
        {line.from === 'you' && <button className="quiet" aria-label={`Undo your edit to ${line.name}`} onClick={() => onEdit(line.id, '')}>Undo</button>}
        <button className="quiet" ref={button} aria-label={`${line.from === 'open' ? 'Fill in' : 'Edit'} ${line.name}`} onClick={start}>
          {line.from === 'open' ? 'Fill in' : 'Edit'}
        </button>
      </div>
    </div>
  );
}
