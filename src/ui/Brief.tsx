import { useEffect, useRef, useState, type Dispatch } from 'react';
import { askedFor, brief, briefText, extras, putOff, ruledOut, type BriefLine } from '../engine/outputs';
import { pickText } from '../engine/picks';
import type { Analysis, DecisionId } from '../engine/types';
import type { Action, Session } from '../session';
import { Approve } from './Approve';
import { CopyButton } from './CopyButton';

type Props = { analysis: Analysis; briefId: string; session: Session; dispatch: Dispatch<Action> };
type OnEdit = (id: DecisionId, text: string) => void;

export function Brief({ analysis, briefId, session, dispatch }: Props) {
  const { edits, notes, fromClient } = session;
  const onEdit: OnEdit = (id, text) => dispatch({ type: 'edit', id, text });
  const more = extras(analysis, notes);
  const out = ruledOut(analysis);
  const off = putOff(analysis);
  return (
    <>
      <h1 className="print-only">Website brief</h1>
      <div className="bar no-print">
        <CopyButton label="Copy brief" text={() => briefText(analysis, edits, false, notes, fromClient)} />
        <CopyButton label="Copy as Markdown" text={() => briefText(analysis, edits, true, notes, fromClient)} secondary />
        <button className="quiet" onClick={() => window.print()}>Print or save as PDF</button>
      </div>
      <div className="fields">
        {brief(analysis, edits).map((line) => <Field key={line.id} line={line} onEdit={onEdit} />)}
      </div>
      {more.length > 0 && (
        <section className="excluded" aria-labelledby="more">
          <h2 id="more">More details</h2>
          <ul>
            {more.map((x) => (
              <li key={x.id} className="more">
                <div><p>{x.text}</p><strong>{x.note}</strong><small>{fromClient.includes(x.id) ? 'Typed by client' : 'Written down by you'}</small></div>
                <button className="quiet" aria-label={`Remove the reply to “${x.text}”`} onClick={() => dispatch({ type: 'note', id: x.id, text: '' })}>Remove</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="excluded" aria-labelledby="excluded">
        <h2 id="excluded">Not included</h2>
        {out.length + off.length > 0
          ? <ul>{off.map((p) => <li key={`p${p.id}`}><p className="cap item">{pickText(p)}</p><small>{p.choice === 'no' ? 'Picked by client: No' : 'Picked by client: Later, so not in this project for now'}</small></li>)}{out.map((f) => <li key={f.id}><q>{f.evidence.quote}</q><small className="t-confirmed">The client ruled out {f.topic}{askedFor(analysis, f) && ' in an answer'}</small></li>)}</ul>
          : <p>Nothing yet. The client hasn’t clearly ruled anything out.</p>}
      </section>
      <Approve analysis={analysis} briefId={briefId} session={session} edits={edits} notes={notes} dispatch={dispatch} />
    </>
  );
}

function Field({ line, onEdit }: { line: BriefLine; onEdit: OnEdit }) {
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

  const start = () => setDraft(line.from === 'you' ? line.text : line.from === 'client' ? [...line.quotes.map((x) => x.text), ...line.picks.map(pickText)].join(', ') : '');
  const finish = () => {
    // Saving the client's words unchanged isn't an edit.
    if (!(line.from === 'client' && draft === [...line.quotes.map((x) => x.text), ...line.picks.map(pickText)].join(', '))) onEdit(line.id, draft ?? '');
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
        {line.from === 'client' && line.quotes.map((x, i) => (
          <div key={i}>
            <p className="client">“{x.text}”</p>
            {(x.asked || i === line.quotes.length - 1 || line.quotes[i + 1]?.asked) && (
              <small className="t-confirmed">{x.asked ? `Answer to “${x.asked}”` : 'From the client'}</small>
            )}
          </div>
        ))}
        {line.from === 'client' && line.picks.map((p) => <div key={p.id}><p className="cap">{pickText(p)}</p><small><strong>Picked by client</strong></small></div>)}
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
