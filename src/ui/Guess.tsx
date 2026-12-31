import { useMemo, useState, type Dispatch } from 'react';
import type { CSSProperties } from 'react';
import { guessCheck, RESULTS, SAMPLE_DRAFT, type Claim } from '../engine/guess';
import { SAMPLES } from '../engine/samples';
import type { Analysis } from '../engine/types';
import type { Action } from '../session';
import { move } from './move';

type Props = { analysis: Analysis; proposal: string; dispatch: Dispatch<Action> };
const nameOf = (r: Claim['result']) => RESULTS.find((x) => x.id === r)!.name;

export function Guess({ analysis, proposal, dispatch }: Props) {
  const [editing, setEditing] = useState(!proposal.trim());
  const claims = useMemo(() => (editing ? [] : guessCheck(proposal, analysis)), [editing, proposal, analysis]);
  const none = claims.filter((c) => c.result === 'none').length;

  if (editing) {
    return (
      <form className="guess" onSubmit={(e) => { e.preventDefault(); if (proposal.trim()) move('update', () => setEditing(false)); }}>
        <h2 className="section-title">Did you promise something they never asked for?</h2>
        <p className="lede">Paste your reply or proposal before you send it. Each claim is checked against the client’s words.</p>
        <label htmlFor="proposal">Your draft</label>
        <textarea id="proposal" className="message" rows={9} value={proposal} onChange={(e) => dispatch({ type: 'proposal', text: e.target.value })} />
        <div className="bar">
          <button className="primary" type="submit" disabled={!proposal.trim()}>Check my draft</button>
          {!proposal.trim() && analysis.source.text === SAMPLES[0]!.text && (
            <button className="quiet" type="button" onClick={() => move('update', () => { dispatch({ type: 'proposal', text: SAMPLE_DRAFT }); setEditing(false); })}>Try a sample draft</button>
          )}
        </div>
      </form>
    );
  }

  let at = 0;
  return (
    <div className="guess">
      <div role="status">
        <h2 className="section-title">
          {claims.length === 0 ? 'No specific claims found' : none === 0 ? 'Every claim has something from the client behind it' : `${none} of ${claims.length} claims ${none === 1 ? 'has' : 'have'} no matching quote`}
        </h2>
        <p className="lede">{claims.length === 0 ? 'The check looks for things like pages, dates, prices, features and who does what.' : 'No match doesn’t mean a claim is untrue. The check can miss a paraphrase, so read each one yourself.'}</p>
      </div>
      <div className="draft">
        {claims.map((c, i) => {
          const before = proposal.slice(at, c.start);
          at = c.end;
          return <span key={c.start}>{before}<mark className={`claim ${c.result}`} style={{ '--i': i } as CSSProperties}>{c.quote}<span className="sr"> ({nameOf(c.result)})</span></mark></span>;
        })}
        {proposal.slice(at)}
      </div>
      <button className="secondary" onClick={() => move('update', () => setEditing(true))}>Edit the draft</button>
      {RESULTS.map(({ id, name }) => {
        const group = claims.filter((c) => c.result === id);
        if (group.length === 0) return null;
        return (
          <section key={id} className="claims" aria-labelledby={`r-${id}`}>
            <h3 id={`r-${id}`}><span className={`claim ${id}`}>{name}</span></h3>
            <ul>
              {group.map((c) => (
                <li key={c.start}>
                  <p>{c.quote}</p>
                  {c.support && (c.support.picked
                    ? <p>{c.support.quote}<small>Picked by client, asked “{c.support.asked}”</small></p>
                    : <p className="client">“{c.support.quote}”{c.support.asked && <small>Answer to “{c.support.asked}”</small>}</p>)}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
