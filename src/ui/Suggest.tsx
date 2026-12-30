import { useEffect, useRef, useState } from 'react';
import { readiness, suggest, type Readiness, type Suggestion } from '../ai';
import { DECISIONS, type DecisionId } from '../engine/types';
import { setWantsAi, wantsAi } from '../history';

type Props = { sentences: string[]; onAdd: (id: DecisionId, text: string) => void };
type State = { at: 'idle' } | { at: 'working'; share: number } | { at: 'done'; found: Suggestion[] } | { at: 'failed' };

const WHY_NOT = {
  unsupported: 'This browser has no built-in AI model. Recent versions of Chrome on a computer have one.',
  unavailable: 'This computer can’t run Chrome’s built-in AI model.',
};

/** Off unless asked for. It can point at a sentence, but only the user can add it, as their own edit. */
export function Suggest({ sentences, onAdd }: Props) {
  const [on, setOn] = useState(wantsAi);
  const [ready, setReady] = useState<Readiness | null>(null);
  const [state, setState] = useState<State>({ at: 'idle' });
  const stop = useRef<AbortController | null>(null);

  useEffect(() => {
    let live = true;
    readiness().then((r) => live && setReady(r));
    return () => { live = false; stop.current?.abort(); };
  }, []);

  const usable = ready === 'ready' || ready === 'download';
  const run = async () => {
    stop.current?.abort();
    const mine = (stop.current = new AbortController());
    setState({ at: 'working', share: ready === 'ready' ? 1 : 0 });
    try {
      const found = await suggest(sentences, (share) => { if (!mine.signal.aborted) setState({ at: 'working', share }); }, mine.signal);
      if (mine.signal.aborted) return;
      setReady('ready');
      setState({ at: 'done', found });
    } catch {
      if (!mine.signal.aborted) setState({ at: 'failed' });
    }
  };

  return (
    <div className="suggest">
      <label className="check">
        <input type="checkbox" checked={on && usable} disabled={!usable} aria-describedby="ai-note"
          onChange={(e) => { setOn(e.target.checked); setWantsAi(e.target.checked); if (!e.target.checked) { stop.current?.abort(); setState({ at: 'idle' }); } }} />
        <span>Use AI to suggest things the rules missed</span>
      </label>
      <p id="ai-note" className="why">
        {ready === null ? 'Checking whether this browser can do it.'
          : ready === 'unsupported' || ready === 'unavailable' ? WHY_NOT[ready]
          : 'It runs on this computer, so the message still isn’t sent anywhere. It never confirms anything.'}
      </p>
      {on && usable && (
        <div role="status">
          {state.at !== 'working' && state.at !== 'done' && (sentences.length === 0
            ? <p className="why">Every sentence was used, so there’s nothing to look through.</p>
            : <>
                {ready === 'download' && <p className="why">Chrome has to download its model first. It’s large, so use an unmetered connection.</p>}
                {state.at === 'failed' && <p className="problem">The model didn’t give an answer. Everything else works as before.</p>}
                <button className="secondary" onClick={run}>{ready === 'download' ? 'Download and look' : 'Look through unused sentences'}</button>
              </>)}
          {state.at === 'working' && (
            <div className="row">
              <p>{state.share < 1 ? `Downloading the model, ${Math.round(state.share * 100)}%` : 'Looking through the sentences'}</p>
              <button className="quiet" onClick={() => { stop.current?.abort(); setState({ at: 'idle' }); }}>Stop</button>
            </div>
          )}
          {state.at === 'done' && (state.found.length === 0 ? <p>It found nothing to suggest.</p> : (
            <ul className="unused">
              {state.found.map((s) => {
                const name = DECISIONS.find((d) => d.id === s.decision)!.name;
                const drop = () => setState({ at: 'done', found: state.found.filter((x) => x !== s) });
                return (
                  <li key={s.quote}>
                    <div><p className="client">“{s.quote}”</p><small>Suggested by AI, for {name}</small></div>
                    <div className="row">
                      <button className="quiet" onClick={() => { onAdd(s.decision, s.quote); drop(); }}>Add to {name}</button>
                      <button className="quiet" aria-label={`Dismiss “${s.quote}”`} onClick={drop}>Dismiss</button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ))}
        </div>
      )}
    </div>
  );
}
