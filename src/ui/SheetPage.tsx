import { useEffect, useState } from 'react';
import { DECISIONS } from '../engine/types';
import { approvalText, changeRequest, readSheet, type Sheet } from '../signoff';
import { CopyButton } from './CopyButton';

/** The brief as the client sees it. Like the question page, it reads only the link. */
export function SheetPage({ fragment }: { fragment: string }) {
  const opened = readSheet(fragment);
  useEffect(() => { document.title = 'Your website brief'; return () => { document.title = 'BriefReady'; }; }, []);
  if (opened.ok) return <Page tag={opened.value.tag} sheet={opened.value.sheet} />;
  return (
    <main className="tap">
      <h1>This link isn’t complete</h1>
      <p className="tap-lede">{opened.problem === 'newer' ? 'It was made with a newer version of this page. Reload and try again.' : 'Part of it is missing. Ask the person who sent it to share it again, and open the whole link.'}</p>
    </main>
  );
}

function Page({ tag, sheet }: { tag: string; sheet: Sheet }) {
  const [answer, setAnswer] = useState<'yes' | 'no' | null>(null);
  const [change, setChange] = useState('');
  const known = new Set(sheet.rows.map((r) => r[0]));
  const open = DECISIONS.filter((_, i) => !known.has(i));
  const text = () => (answer === 'yes' ? approvalText(tag) : changeRequest(change));
  const ready = answer === 'yes' || (answer === 'no' && change.trim() !== '');

  return (
    <main className="tap">
      <h1>Your website brief</h1>
      <p className="tap-lede">This is what has been agreed so far. Check it, then say whether it’s right.</p>
      <dl className="agreed">
        {sheet.rows.map(([i, quotes, picks, ours]) => (
          <div key={i}>
            <dt>{DECISIONS[i]!.name}</dt>
            {quotes.map((q) => <dd key={q} className="client">“{q}”</dd>)}
            {picks.map((p) => <dd key={p}><span className="cap">{p}</span><small>You picked this</small></dd>)}
            {ours !== 0 && <dd>{ours}<small>Not your words. This was written for you, so check it.</small></dd>}
          </div>
        ))}
        {sheet.more.map(([q, note, theirs]) => <div key={q}><dt>{q}</dt><dd>{note}<small>{theirs ? 'You typed this' : 'Not your words. This was written for you, so check it.'}</small></dd></div>)}
      </dl>
      {sheet.out.length > 0 && (
        <section className="agreed-list"><h2>Not included</h2><ul>{sheet.out.map(([t, quoted]) => <li key={t} className={quoted ? 'client' : 'cap'}>{quoted ? `“${t}”` : t}</li>)}</ul></section>
      )}
      {open.length > 0 && (
        <section className="agreed-list"><h2>Still to decide</h2><ul>{open.map((d) => <li key={d.id}>{d.name}</li>)}</ul></section>
      )}
      <fieldset className="times verdict">
        <legend>Is this right?</legend>
        {([['yes', 'Yes, it’s right'], ['no', 'Change something']] as const).map(([id, name]) => (
          <label key={id}><input type="radio" name="verdict" checked={answer === id} onChange={() => setAnswer(id)} /><span className="option">{name}</span></label>
        ))}
      </fieldset>
      {answer === 'no' && (
        <div className="enter tap-change">
          <label htmlFor="change">What should change?</label>
          <textarea id="change" rows={3} maxLength={1000} value={change} onChange={(e) => setChange(e.target.value)} />
        </div>
      )}
      <div className="tap-send at-end">
        <p role="status">{ready ? 'Ready to send. Nothing goes out until you send it.' : answer === 'no' ? 'Say what should change' : 'Choose an answer above'}</p>
        {ready && (
          <div className="row">
            <a className="primary" href={`https://wa.me/?text=${encodeURIComponent(text())}`} target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>
            <CopyButton label="Copy reply" text={text} secondary />
          </div>
        )}
      </div>
    </main>
  );
}
