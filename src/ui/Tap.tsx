import { useEffect, useState } from 'react';
import { STYLES, TIMES } from '../engine/picks';
import { MAX_ANSWER, readLink, replyText, type Link, type TapQuestion } from '../share';
import { CopyButton } from './CopyButton';
import { StyleSample } from './Site';

/** The client's page. It reads everything from the link and never opens the freelancer's saved work. */
export function Tap({ fragment }: { fragment: string }) {
  const opened = readLink(fragment);
  useEffect(() => { document.title = 'Questions about your website'; return () => { document.title = 'BriefReady'; }; }, []);
  if (opened.ok) return <Answers link={opened.value} />;
  return (
    <main className="tap">
      <h1>This link isn’t complete</h1>
      <p className="tap-lede">
        {opened.problem === 'newer'
          ? 'It was made with a newer version of this page. Reload and try again.'
          : 'Part of it is missing. Ask the person who sent it to share it again, and open the whole link.'}
      </p>
    </main>
  );
}

const store = (tag: string) => `briefready.reply.${tag}`;
function restore(tag: string): Record<number, string> {
  try {
    const data: unknown = JSON.parse(sessionStorage.getItem(store(tag)) ?? '{}');
    return Object.fromEntries(Object.entries(data ?? {}).filter(([, v]) => typeof v === 'string'));
  } catch {
    return {};
  }
}

function Answers({ link }: { link: Link }) {
  const [answers, setAnswers] = useState(() => restore(link.tag));
  // Phones often reload a page after a trip to WhatsApp.
  useEffect(() => { try { sessionStorage.setItem(store(link.tag), JSON.stringify(answers)); } catch { /* Kept in memory only. */ } }, [answers, link.tag]);
  const set = (i: number, value: string) => setAnswers((a) => ({ ...a, [i]: value }));
  const done = link.questions.filter((_, i) => answers[i]?.trim()).length;
  const text = () => replyText(link, answers);

  return (
    <main className="tap">
      <h1>{link.questions.length === 1 ? 'One question' : 'A few questions'} about your website</h1>
      <p className="tap-lede">Answer what you can and skip the rest. Nothing is sent until you send it yourself.</p>
      <ol className="tap-list">
        {link.questions.map((q, i) => <Question key={i} q={q} name={`q${i}`} value={answers[i] ?? ''} onChange={(v) => set(i, v)} />)}
      </ol>
      <div className="tap-send">
        <p role="status">{done === 0 ? 'No answers yet' : `${done} of ${link.questions.length} answered`}</p>
        {done > 0 && (
          <div className="row">
            <a className="primary" href={`https://wa.me/?text=${encodeURIComponent(text())}`} target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>
            <CopyButton label="Copy reply" text={text} secondary />
          </div>
        )}
      </div>
    </main>
  );
}

function Question({ q, name, value, onChange }: { q: TapQuestion; name: string; value: string; onChange: (v: string) => void }) {
  if (q.kind === 'text') {
    return (
      <li>
        <label htmlFor={name}>{q.text}</label>
        <textarea id={name} rows={2} maxLength={MAX_ANSWER} value={value} onChange={(e) => onChange(e.target.value)} />
        {value.length > MAX_ANSWER - 50 && <small>{MAX_ANSWER - value.length} characters left</small>}
      </li>
    );
  }
  const options = q.kind === 'style' ? STYLES : TIMES;
  return (
    <li>
      <fieldset className={q.kind === 'style' ? 'styles' : 'times'}>
        <legend>{q.text}</legend>
        {options.map((o) => (
          <label key={o.id}>
            <input type="radio" name={name} checked={value === o.id} onChange={() => onChange(o.id)} />
            {q.kind === 'style' && <StyleSample id={o.id as (typeof STYLES)[number]['id']} />}
            <span className="option">{o.name}</span>
          </label>
        ))}
      </fieldset>
      {value && <button className="quiet" onClick={() => onChange('')}>Skip this one</button>}
    </li>
  );
}
