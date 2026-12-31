import { useMemo, useRef, useState, type ReactNode } from 'react';
import { analyse } from '../engine/analyse';
import { SAMPLES } from '../engine/samples';
import type { Pick } from '../engine/types';
import { LARGEST_FILE, readChat, readFile } from '../importFile';
import { Site } from './Site';
import { SoFar } from './SoFar';
import { move } from './move';

type Props = {
  draft: string; saved: boolean; editing: boolean; hasWork: boolean; children: ReactNode;
  onDraft: (t: string) => void; onRead: (t: string) => void; onSample: (t: string) => void; onKeep: () => void; onKeepBoth: () => void;
};

export function Paste({ draft, saved, editing, hasWork, children, onDraft, onRead, onSample, onKeep, onKeepBoth }: Props) {
  const [empty, setEmpty] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const hasText = draft.trim().length > 0;
  const file = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState('');
  const [over, setOver] = useState(false);
  const chat = useMemo(() => readChat(draft), [draft]);

  const take = async (f: File | undefined) => {
    if (!f) return;
    try {
      // Anything over the limit is refused by size, so there's no need to read all of it.
      const r = readFile(f.name, new Uint8Array(await f.slice(0, LARGEST_FILE + 1).arrayBuffer()));
      setProblem(r.ok ? '' : r.problem);
      if (r.ok) { setEmpty(false); onDraft(r.text); }
    } catch {
      setProblem('That file couldn’t be opened. Try again, or paste the text.');
    }
  };

  const submit = () => {
    if (hasText) return onRead(draft);
    setEmpty(true);
    box.current?.focus();
  };

  return (
    <main>
    <div className="paste">
      <div className="intro">
        <h1>See what your client decided, and what they didn’t.</h1>
        <p>Paste their message. BriefReady quotes what’s settled and asks about the rest. It never guesses.</p>
        <figure className="demo" aria-label="Example: in “Build a modern website quickly”, website is clear, modern and quickly need a question, and the pages are missing.">
          <div aria-hidden="true">
            <span className="word">Build a</span>
            <span className="word"><span className="mark unclear">modern</span><small className="t-unclear">Which style?</small></span>
            <span className="word"><span className="mark confirmed">website</span><small className="t-confirmed">Clear</small></span>
            <span className="word"><span className="mark unclear">quickly</span><small className="t-unclear">By when?</small></span>
            <span className="word"><Caret /><small className="t-missing">How many pages?</small></span>
          </div>
        </figure>
      </div>

      <form
        className={`sheet compose${over ? ' over' : ''}`} onSubmit={(e) => { e.preventDefault(); submit(); }}
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
        onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); void take(e.dataTransfer.files[0]); } setOver(false); }}
      >
        <div className="compose-head">
          <label htmlFor="message">Your client’s message</label>
          <button className="quiet" type="button" onClick={() => file.current?.click()}>Open a file</button>
          <input ref={file} type="file" hidden accept=".txt,.md,.eml" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
        <textarea
          id="message" ref={box} value={draft} spellCheck={false}
          placeholder="Hi, we need a website for…"
          aria-invalid={empty && !hasText} aria-describedby="compose-note"
          onChange={(e) => { setEmpty(false); setProblem(''); onDraft(e.target.value); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(); }}
        />
        <p role="alert" className="problem">{problem}</p>
        {chat && (
          <div className="chat" role="group" aria-label="Whose messages to keep">
            <p><strong>This looks like a chat.</strong> Which one is your client? The dates and everyone else’s messages will be taken out.</p>
            <div className="row wrap">
              {chat.people.slice(0, 8).map((p) => <button key={p.name} type="button" className="secondary" onClick={() => { onDraft(chat.only(p.name)); box.current?.focus(); }}>{p.name}</button>)}
            </div>
          </div>
        )}
        {!chat && <SoFar text={draft} />}
        <div className="compose-foot">
          <button className="primary" type="submit">{editing ? 'Read it again' : 'Read the message'}</button>
          <p id="compose-note" role="status" className={empty && !hasText ? 't-missing' : undefined}>
            {empty && !hasText
              ? 'There’s nothing to read yet. Paste a message, or try a sample below.'
              : saved ? 'Stays in this browser. On a shared computer, clear it when you’re done.' : 'Stays in this browser, which won’t let us save it.'}
          </p>
        </div>
        {editing && (
          <div className="kept">
            <p>{hasWork ? 'Your edits and the client’s answers stay with this brief.' : 'This changes the brief you have open.'}</p>
            <div className="row wrap">
              <button className="quiet" type="button" onClick={onKeep}>Go back without changing it</button>
              {hasText && <button className="quiet" type="button" onClick={onKeepBoth}>Make this a separate brief</button>}
            </div>
          </div>
        )}
        {!hasText && !editing && (
          <div className="samples">
            <h2>Or try a sample</h2>
            <ul>
              {SAMPLES.map((s) => (
                <li key={s.name}>
                  <button type="button" onClick={() => onSample(s.text)}>
                    <span>{s.name}</span>
                    <q>{s.text}</q>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </form>
    </div>
    {children}
    <Demo />
    </main>
  );
}

const TAPS: Pick[] = [
  { id: '1', decision: 'features', about: 'a blog', question: '', choice: 'now' },
  { id: '2', decision: 'branding', question: '', choice: 'airy' },
];
const REPLY = [{ id: '1', decision: 'content' as const, question: '', about: 'the text', text: 'I will write it' }];

/** The same rules and the same picture as the real thing, run on the first sample. */
function Demo() {
  const [answered, setAnswered] = useState(false);
  const text = SAMPLES[0]!.text;
  const analysis = useMemo(() => (answered ? analyse(text, REPLY, TAPS) : analyse(text)), [answered, text]);
  return (
    <section className="show" aria-labelledby="show-title">
      <div>
        <h2 id="show-title">Watch the site come into focus</h2>
        <p>This is all one bakery’s message tells you. The rest stays blurry until the client answers.</p>
        <q className="show-quote">{text}</q>
        <div className="switch" role="group" aria-label="What to draw">
          <button aria-pressed={!answered} onClick={() => move('update', () => setAnswered(false))}>Their message</button>
          <button aria-pressed={answered} onClick={() => move('update', () => setAnswered(true))}>After three answers</button>
        </div>
      </div>
      <Site analysis={analysis} edits={{}} />
    </section>
  );
}

export const Caret = () => (
  <svg className="caret" viewBox="0 0 16 14" aria-hidden="true"><path d="M2 12.5 8 2l6 10.5" /></svg>
);
