import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { analyse } from '../engine/analyse';
import { count } from '../engine/outputs';
import { EMPTY, load, reduce, save, TABS, type Tab } from '../session';
import { Brief } from './Brief';
import { Checklist } from './Checklist';
import { Letter } from './Letter';
import { Paste } from './Paste';
import { Questions } from './Questions';
import { Review } from './Review';

const TAB_NAMES: Record<Tab, string> = { review: 'Review', brief: 'Brief', checklist: 'Checklist', questions: 'Questions' };

export function App() {
  const [session, dispatch] = useReducer(reduce, EMPTY, load);
  const [active, setActive] = useState<string | null>(null);
  const [saved, setSaved] = useState(true);
  const [letterOpen, setLetterOpen] = useState(false);
  const analysis = useMemo(() => (session.message === null ? null : analyse(session.message, session.answers)), [session.message, session.answers]);
  const clearing = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  useEffect(() => setSaved(save(session)), [session]);
  useEffect(() => {
    if (moved.current && session.message !== null) {
      window.scrollTo(0, 0);
      heading.current?.focus({ preventScroll: true });
    }
    moved.current = true;
  }, [session.message]);

  const pick = (id: string, from: 'letter' | 'review') => {
    const next = active === id && from === 'review' ? null : id;
    setActive(next);
    if (from === 'letter' && session.tab !== 'review') dispatch({ type: 'tab', tab: 'review' });
    if (next) {
      requestAnimationFrame(() => {
        const target = document.querySelector(`[data-${from === 'letter' ? 'row' : 'phrase'}="${CSS.escape(next)}"]`);
        target?.scrollIntoView({ block: 'nearest' });
      });
    }
  };

  const c = analysis && count(analysis, session.edits);

  return (
    <>
      <header className="top">
        <p className="wordmark">BriefReady</p>
        <div className="top-actions">
          {analysis && <button className="quiet" onClick={() => { setActive(null); dispatch({ type: 'back' }); }}>Edit message</button>}
          {(analysis || session.draft) && (
            <button className="quiet" onClick={() => clearing.current?.showModal()}>Clear everything</button>
          )}
        </div>
      </header>

      {!analysis || !c ? (
        <Paste draft={session.draft} onDraft={(text) => dispatch({ type: 'draft', text })} onRead={(text) => dispatch({ type: 'read', text })} saved={saved}
          hasWork={Object.keys(session.edits).length + session.answers.length + Object.keys(session.notes).length > 0} />
      ) : (
        <main className={`desk show-${session.tab}`}>
          <section className="results" aria-labelledby="summary">
            <h1 id="summary" className="summary" ref={heading} tabIndex={-1}>
              <span>{c.confirmed} of 13 decisions confirmed,</span>{' '}
              <span>{c.unclear} unclear, {c.missing} missing{c.edited > 0 && `, ${c.edited} filled in by you`}</span>
            </h1>
            <nav className="tabs" aria-label="Views">
              {TABS.map((t) => (
                <button key={t} aria-current={session.tab === t ? 'page' : undefined} onClick={() => dispatch({ type: 'tab', tab: t })}>
                  {TAB_NAMES[t]}
                </button>
              ))}
            </nav>
          </section>

          <aside className={letterOpen ? 'letter-side open' : 'letter-side'} aria-label="The client’s message">
            <button className="letter-toggle quiet" aria-expanded={letterOpen} onClick={() => setLetterOpen(!letterOpen)}>
              {letterOpen ? 'Hide the client’s message' : 'Show the client’s message'}
            </button>
            <Letter analysis={analysis} edits={session.edits} active={active} onPick={(id) => pick(id, 'letter')} />
            <p className="saved">{saved ? 'Saved in this browser only. Nothing is sent anywhere.' : 'This browser won’t let us save your work, so keep this tab open.'}</p>
          </aside>

          <div className="panel">
            {session.tab === 'review' && (
              <Review analysis={analysis} edits={session.edits} active={active} onPick={(id) => pick(id, 'review')} onTab={(tab) => dispatch({ type: 'tab', tab })}
                onEdit={(id, text) => dispatch({ type: 'edit', id, text })} />
            )}
            {session.tab === 'brief' && <Brief analysis={analysis} edits={session.edits} notes={session.notes} dispatch={dispatch} />}
            {session.tab === 'checklist' && <Checklist analysis={analysis} ticked={session.ticked} onTick={(id) => dispatch({ type: 'tick', id })} />}
            {session.tab === 'questions' && <Questions analysis={analysis} session={session} dispatch={dispatch} />}
          </div>
        </main>
      )}

      <dialog ref={clearing} className="dialog" aria-labelledby="clear-title">
        <h2 id="clear-title">Clear everything?</h2>
        <p>This removes the message, the client’s answers, your edits and your ticks from this browser. It can’t be undone.</p>
        <div className="row">
          <button className="primary" onClick={() => { clearing.current?.close(); setActive(null); dispatch({ type: 'clear' }); }}>Clear everything</button>
          <button className="secondary" autoFocus onClick={() => clearing.current?.close()}>Keep my work</button>
        </div>
      </dialog>
    </>
  );
}
