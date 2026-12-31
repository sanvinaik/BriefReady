import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { analyse } from '../engine/analyse';
import { count } from '../engine/outputs';
import * as history from '../history';
import { hasWork, reduce, TABS, type Action, type Tab } from '../session';
import { Brief } from './Brief';
import { Changes } from './Changes';
import { Checklist } from './Checklist';
import { Guess } from './Guess';
import { History } from './History';
import { Letter } from './Letter';
import { move } from './move';
import { Paste } from './Paste';
import { Questions } from './Questions';
import { Review } from './Review';
import { Site } from './Site';

const TAB_NAMES: Record<Tab, string> = { review: 'Review', questions: 'Questions', brief: 'Brief', checklist: 'Checklist', guess: 'Guess check', changes: 'Changes' };

type BriefAction = Action | { type: 'open'; brief: history.Saved };

function change(b: history.Saved, a: BriefAction): history.Saved {
  if (a.type === 'open') return a.brief;
  const session = reduce(b.session, a);
  return session === b.session ? b : { ...b, session, updated: a.type === 'tab' ? b.updated : Date.now() };
}

function showShelf() {
  const title = document.getElementById('history-title');
  title?.scrollIntoView({ block: 'center' });
  title?.focus({ preventScroll: true });
}

export function App() {
  const [current, dispatch] = useReducer(change, undefined, history.open);
  const [active, setActive] = useState<string | null>(null);
  const [saved, setSaved] = useState(true);
  const [sideOpen, setSideOpen] = useState(false);
  const [shelf, setShelf] = useState(history.list);
  const { session } = current;
  const reading = session.message !== null && !session.editing;
  const analysis = useMemo(
    () => (session.message === null || session.editing ? null : analyse(session.message, session.answers, session.picks)),
    [session.message, session.editing, session.answers, session.picks],
  );
  const clearing = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const toShelf = useRef(false);

  const refresh = useCallback(() => setShelf(history.list()), []);
  useEffect(() => { setSaved(history.save(current)); refresh(); }, [current, refresh]);
  // Another tab may have added, changed or deleted a brief.
  useEffect(() => {
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [refresh]);
  useEffect(() => {
    if (moved.current) {
      window.scrollTo(0, 0);
      if (toShelf.current) showShelf();
      toShelf.current = false;
      if (reading) heading.current?.focus({ preventScroll: true });
    }
    moved.current = true;
  }, [reading, current.id]);

  const open = (brief: history.Saved) =>
    move(brief.session.message === null ? 'home' : 'open', () => { setActive(null); setSideOpen(false); dispatch({ type: 'open', brief }); });
  const go = (tab: Tab, after?: () => void) => {
    if (tab === session.tab) return after?.();
    move(TABS.indexOf(tab) > TABS.indexOf(session.tab) ? 'next' : 'back', () => dispatch({ type: 'tab', tab }), after);
  };
  // On a phone the tabs scroll sideways, so the open one may be out of sight.
  useEffect(() => {
    const row = document.querySelector('.tabs');
    const on = row?.querySelector<HTMLElement>('[aria-current]');
    if (row && on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  }, [session.tab, reading]);
  /** The brief on screen is already saved, so moving on never overwrites it. */
  const start = (text?: string) => {
    const fresh = history.blank();
    open(text === undefined ? fresh : { ...fresh, session: reduce(fresh.session, { type: 'read', text }) });
  };
  const keepBoth = () => {
    const text = session.draft;
    history.save({ ...current, session: reduce(session, { type: 'keep-message' }) });
    start(text);
  };
  const others = shelf.briefs.filter((b) => b.id !== current.id);

  const pick = (id: string, from: 'letter' | 'review') => {
    const next = active === id ? null : id;
    setActive(next);
    const show = () => {
      if (next) document.querySelector(`[data-${from === 'letter' ? 'row' : 'phrase'}="${CSS.escape(next)}"]`)?.scrollIntoView({ block: 'nearest' });
    };
    if (from === 'letter' && session.tab !== 'review') go('review', show);
    else requestAnimationFrame(show);
  };

  const c = analysis && count(analysis, session.edits);
  const rest = c && [`${c.unclear} unclear`, `${c.missing} missing`, c.picked > 0 && `${c.picked} picked by client`, c.edited > 0 && `${c.edited} filled in by you`].filter(Boolean).join(', ');

  return (
    <>
      <header className="top">
        <p className="wordmark">BriefReady</p>
        <div className="top-actions">
          {analysis && <button className="quiet" onClick={() => { toShelf.current = true; start(); }}>All briefs</button>}
          {!analysis && others.length > 0 && <button className="quiet" onClick={showShelf}>Your briefs</button>}
          {analysis && <button className="quiet" onClick={() => move('home', () => { setActive(null); dispatch({ type: 'edit-message' }); })}>Edit message</button>}
          {(!history.isBlank(current) || shelf.briefs.length + shelf.damaged.length > 0) && (
            <button className="quiet" onClick={() => clearing.current?.showModal()}>Clear everything</button>
          )}
        </div>
      </header>

      {!analysis || !c ? (
        <Paste
          key={current.id} draft={session.draft} saved={saved} editing={session.editing} hasWork={hasWork(session)}
          onDraft={(text) => dispatch({ type: 'draft', text })} onRead={(text) => move('open', () => dispatch({ type: 'read', text }))}
          onSample={start} onKeep={() => move('open', () => dispatch({ type: 'keep-message' }))} onKeepBoth={keepBoth}
        >
          <History
            briefs={others} damaged={shelf.damaged} onOpen={open}
            onRename={(b, name) => { history.rewrite({ ...b, name }); refresh(); }}
            onDuplicate={(b) => { history.rewrite(history.copy(b)); refresh(); }}
            onDelete={(key) => { history.remove(key); refresh(); }}
          />
        </Paste>
      ) : (
        <main className={`desk show-${session.tab}`}>
          <section className="results" aria-labelledby="summary">
            <h1 id="summary" className="summary" ref={heading} tabIndex={-1}>
              <span><b key={c.confirmed} className="tick">{c.confirmed}</b> of 13 decisions confirmed</span>{' '}
              <span>{rest}</span>
            </h1>
            <nav className="tabs" aria-label="Views">
              {TABS.map((t) => (
                <button key={t} aria-current={session.tab === t ? 'page' : undefined} onClick={() => go(t)}>{TAB_NAMES[t]}{session.tab === t && <i className="tab-line" />}</button>
              ))}
            </nav>
          </section>

          <aside className={sideOpen ? 'side open' : 'side'} aria-label="The client’s message and a picture of the site">
            <button className="side-toggle quiet" aria-expanded={sideOpen} onClick={() => setSideOpen(!sideOpen)}>
              {sideOpen ? 'Hide the message and picture' : 'Show the message and picture'}
            </button>
            <Letter analysis={analysis} edits={session.edits} active={active} onPick={(id) => pick(id, 'letter')} />
            <Site analysis={analysis} edits={session.edits} />
            <p className="saved">{saved ? 'Saved in this browser only.' : 'This browser couldn’t save your work. Delete old briefs to make room, and keep this tab open.'}</p>
          </aside>

          <div className="panel">
            {session.tab === 'review' && (
              <Review analysis={analysis} edits={session.edits} active={active} onPick={(id) => pick(id, 'review')} onTab={go}
                onEdit={(id, text) => dispatch({ type: 'edit', id, text })} />
            )}
            {session.tab === 'questions' && (
              <Questions analysis={analysis} briefId={current.id} session={session} dispatch={dispatch}
                others={() => others.map((b) => ({ id: b.id, title: history.title(b), session: b.session }))}
                onOpen={(id) => { const b = others.find((x) => x.id === id); if (b) open(b); }} />
            )}
            {session.tab === 'brief' && <Brief analysis={analysis} briefId={current.id} session={session} dispatch={dispatch} />}
            {session.tab === 'checklist' && <Checklist analysis={analysis} ticked={session.ticked} onTick={(id) => dispatch({ type: 'tick', id })} />}
            {session.tab === 'guess' && <Guess analysis={analysis} proposal={session.proposal} dispatch={dispatch} />}
            {session.tab === 'changes' && <Changes analysis={analysis} later={session.later} dispatch={dispatch} />}
          </div>
        </main>
      )}

      <dialog ref={clearing} className="dialog" aria-labelledby="clear-title">
        <h2 id="clear-title">Clear everything?</h2>
        <p>This removes every brief saved in this browser, including this one, with all messages, answers, edits and ticks. It can’t be undone.</p>
        <div className="row">
          <button className="primary" onClick={() => { clearing.current?.close(); history.clearAll(); start(); refresh(); }}>Clear everything</button>
          <button className="secondary" autoFocus onClick={() => clearing.current?.close()}>Keep my work</button>
        </div>
      </dialog>
    </>
  );
}
