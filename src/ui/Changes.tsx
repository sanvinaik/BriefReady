import { useMemo, useState, type Dispatch } from 'react';
import { changeReply, changesIn, EFFECTS, SAMPLE_LATER } from '../engine/changes';
import { SAMPLES } from '../engine/samples';
import type { Analysis } from '../engine/types';
import type { Action } from '../session';
import { CopyButton } from './CopyButton';
import { move } from './move';

type Props = { analysis: Analysis; later: string; dispatch: Dispatch<Action> };

export function Changes({ analysis, later, dispatch }: Props) {
  const [editing, setEditing] = useState(!later.trim());
  const changes = useMemo(() => (editing ? [] : changesIn(later, analysis)), [editing, later, analysis]);
  const real = changes.filter((c) => c.effect !== 'same');

  if (editing) {
    return (
      <form className="guess" onSubmit={(e) => { e.preventDefault(); if (later.trim()) move('update', () => setEditing(false)); }}>
        <h2 className="section-title">Did they just change the plan?</h2>
        <p className="lede">Paste their newest message to see what’s new, what’s different and what they no longer want. Nothing is added to the brief yet.</p>
        <label htmlFor="later">Their new message</label>
        <textarea id="later" className="message client" rows={7} value={later} onChange={(e) => dispatch({ type: 'later', text: e.target.value })} />
        <div className="bar">
          <button className="primary" type="submit" disabled={!later.trim()}>See what changed</button>
          {!later.trim() && analysis.source.text === SAMPLES[0]!.text && (
            <button className="quiet" type="button" onClick={() => move('update', () => { dispatch({ type: 'later', text: SAMPLE_LATER }); setEditing(false); })}>Try a sample message</button>
          )}
        </div>
      </form>
    );
  }

  return (
    <div className="guess changes">
      <div role="status">
        <h2 className="section-title">{real.length === 0 ? 'Nothing different found' : real.length === 1 ? 'One thing is different' : `${real.length} things are different`}</h2>
        <p className="lede">The check can miss things, such as a new style or a reworded request, so read the message yourself too.</p>
      </div>
      {EFFECTS.map(({ id, name }) => {
        const group = changes.filter((c) => c.effect === id);
        if (group.length === 0) return null;
        return (
          <section key={id} className={`claims effect ${id}`} aria-labelledby={`e-${id}`}>
            <h3 id={`e-${id}`}>{name}</h3>
            <ul>
              {group.map((c) => (
                <li key={c.start}>
                  <p className="client">“{c.quote}”{c.open && <small>Not a firm decision yet</small>}</p>
                  {id !== 'same' && (c.before
                    ? <p className="before"><small>Before</small>{c.before.picked ? c.before.quote : <span className="client">“{c.before.quote}”</span>}{c.before.asked && <small>{c.before.picked ? 'Picked by client, asked' : 'Answer to'} “{c.before.asked}”</small>}</p>
                    : <p className="before"><small>Not mentioned before</small></p>)}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <div className="next-step">
        <p className="lede">Adding the message puts it into the brief. If it clashes with something they said earlier, that goes back to unclear until they choose.</p>
        <div className="row wrap">
          <button className="primary" onClick={() => move('back', () => dispatch({ type: 'add-later', topics: changes.map((c) => c.topic) }))}>Add it to the brief</button>
          {real.length > 0 && <CopyButton label="Copy a reply" text={() => changeReply(changes)} secondary />}
          <button className="quiet" onClick={() => move('update', () => setEditing(true))}>Edit the message</button>
        </div>
      </div>
    </div>
  );
}
