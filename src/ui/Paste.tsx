import { useMemo, useRef, useState, type ReactNode } from 'react';
import { analyse } from '../engine/analyse';
import { SAMPLES } from '../engine/samples';
import type { Pick } from '../engine/types';
import { Site } from './Site';

type Props = {
  draft: string; saved: boolean; editing: boolean; hasWork: boolean; children: ReactNode;
  onDraft: (t: string) => void; onRead: (t: string) => void; onSample: (t: string) => void; onKeep: () => void; onKeepBoth: () => void;
};

export function Paste({ draft, saved, editing, hasWork, children, onDraft, onRead, onSample, onKeep, onKeepBoth }: Props) {
  const [empty, setEmpty] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const hasText = draft.trim().length > 0;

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

      <form className="sheet compose" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label htmlFor="message">Your client’s message</label>
        <textarea
          id="message" ref={box} value={draft} spellCheck={false}
          placeholder="Hi, we need a website for…"
          aria-invalid={empty && !hasText} aria-describedby="compose-note"
          onChange={(e) => { setEmpty(false); onDraft(e.target.value); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(); }}
        />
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
          <button aria-pressed={!answered} onClick={() => setAnswered(false)}>Their message</button>
          <button aria-pressed={answered} onClick={() => setAnswered(true)}>After three answers</button>
        </div>
      </div>
      <Site analysis={analysis} edits={{}} />
    </section>
  );
}

export const Caret = () => (
  <svg className="caret" viewBox="0 0 16 14" aria-hidden="true"><path d="M2 12.5 8 2l6 10.5" /></svg>
);
