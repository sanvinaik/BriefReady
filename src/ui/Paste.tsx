import { useRef, useState } from 'react';
import { SAMPLES } from '../engine/samples';

type Props = { draft: string; onDraft: (t: string) => void; onRead: (t: string) => void; saved: boolean; hasWork: boolean };

export function Paste({ draft, onDraft, onRead, saved, hasWork }: Props) {
  const [empty, setEmpty] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const hasText = draft.trim().length > 0;

  const submit = () => {
    if (hasText) return onRead(draft);
    setEmpty(true);
    box.current?.focus();
  };

  return (
    <main className="paste">
      <div className="intro">
        <h1>See what your client decided, and what they didn’t.</h1>
        <p>Paste their message. BriefReady quotes what’s settled and writes the questions for the rest. It never fills in the gaps itself.</p>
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
        {hasWork && <p className="kept">Your edits and the client’s answers are kept. For a different client, use Clear everything first.</p>}
        <div className="compose-foot">
          <button className="primary" type="submit">Read the message</button>
          <p id="compose-note" role="status" className={empty && !hasText ? 't-missing' : undefined}>
            {empty && !hasText
              ? 'There’s nothing to read yet. Paste a message, or try a sample below.'
              : saved ? 'Stays in this browser. On a shared computer, clear it when you’re done.' : 'Stays in this browser, which won’t let us save it.'}
          </p>
        </div>
        {!hasText && (
          <div className="samples">
            <h2>Or try a sample</h2>
            <ul>
              {SAMPLES.map((s) => (
                <li key={s.name}>
                  <button type="button" onClick={() => onRead(s.text)}>
                    <span>{s.name}</span>
                    <q>{s.text}</q>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </form>
    </main>
  );
}

export const Caret = () => (
  <svg className="caret" viewBox="0 0 16 14" aria-hidden="true"><path d="M2 12.5 8 2l6 10.5" /></svg>
);
