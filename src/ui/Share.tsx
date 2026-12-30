import { useMemo, useRef, useState, type Dispatch } from 'react';
import { encode } from 'uqr';
import type { Session, Action } from '../session';
import { checkReply, replyAction, valueName, type Checked } from '../incoming';
import { linkFor, linkHash, MAX_TAPS, type TapQuestion } from '../share';
import { CopyButton } from './CopyButton';

/** Larger codes are still valid, but phones struggle to read them off a projector. */
const LARGEST_CODE = 18;
const base = () => location.href.split('#')[0]!;

function makeLink(briefId: string, all: TapQuestion[]) {
  for (let n = Math.min(all.length, MAX_TAPS); n > 0; n--) {
    const link = linkFor(briefId, all.slice(0, n));
    const url = base() + linkHash(link);
    try {
      return { link, url, code: encode(url, { ecc: 'L', maxVersion: LARGEST_CODE, border: 3 }) };
    } catch { /* Too long for one code, so try with one question fewer. */ }
  }
  return null;
}

function Code({ data }: { data: boolean[][] }) {
  const path = data.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : []))).join('');
  return <svg className="qr" viewBox={`0 0 ${data.length} ${data.length}`} role="img" aria-label="QR code for the client’s link" shapeRendering="crispEdges"><path d={path} /></svg>;
}

type Props = { briefId: string; session: Session; questions: TapQuestion[]; dispatch: Dispatch<Action> };

export function ShareLink({ briefId, session, questions, dispatch }: Props) {
  const made = useMemo(() => makeLink(briefId, questions), [briefId, questions]);
  const big = useRef<HTMLDialogElement>(null);
  if (!made) return null;
  const { link, url, code } = made;
  const shared = session.sent.some((s) => s.tag === link.tag);
  const local = /^(?:localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const rest = questions.length - link.questions.length;

  return (
    <section className="share" aria-labelledby="share-title">
      <h2 id="share-title" className="section-title">Send a link they can tap</h2>
      <p className="lede">Your client picks a style, taps Now, Later or No, and sends the answers back on WhatsApp. No sign-up on either side.</p>
      {!shared ? (
        <button className="primary" onClick={() => dispatch({ type: 'sent', tag: link.tag, questions: link.questions })}>
          {session.sent.length > 0 ? 'Make a new link' : 'Make the link'}
        </button>
      ) : (
        <div className="share-body">
          <button className="qr-button" aria-label="Show the QR code large" onClick={() => big.current?.showModal()}><Code data={code.data} /></button>
          <div>
            <div className="row wrap">
              <CopyButton label="Copy link" text={() => url} />
              <a className="secondary" href={url} target="_blank" rel="noopener noreferrer">Open it</a>
            </div>
            <p className="why">{local ? 'You’re running this on your own computer, so the link won’t open on another phone until the app is online.' : 'Scan the code or send the link.'}</p>
          </div>
          <details>
            <summary>What the link contains</summary>
            <p className="why">Only these {link.questions.length === 1 ? 'words' : 'questions'}. The rest of the message stays here.</p>
            <ol>{link.questions.map((q) => <li key={q.text}>{q.text}</li>)}</ol>
          </details>
          {rest > 0 && <p className="why">{rest === 1 ? 'One more question is' : `${rest} more questions are`} left out, so the link stays short and the code is easy to scan. Ask {rest === 1 ? 'it' : 'them'} next time.</p>}
          <dialog ref={big} className="dialog qr-dialog" aria-label="QR code" onClick={() => big.current?.close()}>
            <Code data={code.data} />
            <button className="primary" autoFocus>Close</button>
          </dialog>
        </div>
      )}
    </section>
  );
}

type ReplyProps = { session: Session; questions: TapQuestion[]; others: () => { id: string; title: string; session: Session }[]; onOpen: (id: string) => void; dispatch: Dispatch<Action>; onSaid: (s: string) => void };

export function PasteReply({ session, questions, others, onOpen, dispatch, onSaid }: ReplyProps) {
  const [text, setText] = useState('');
  const [checked, setChecked] = useState<Checked | null>(null);
  const add = () => {
    if (!checked?.ok) return;
    const fresh = checked.items.filter((i) => !i.settled).length;
    dispatch(replyAction(checked.code, checked.items));
    setText('');
    setChecked(null);
    onSaid(`${fresh === 1 ? 'One answer' : `${fresh} answers`} added.`);
  };
  return (
    <form className="paste-reply" onSubmit={(e) => { e.preventDefault(); setChecked(checkReply(text, session, questions, others())); }}>
      <label htmlFor="reply">Paste the whole message they sent back</label>
      <textarea id="reply" rows={3} value={text} onChange={(e) => { setText(e.target.value); setChecked(null); }} />
      {!checked?.ok && <button className="primary" type="submit" disabled={!text.trim()}>Read their reply</button>}
      <div role="status">
        {checked && !checked.ok && (
          <p className="problem">{checked.message} {checked.brief && <button type="button" className="quiet" onClick={() => onOpen(checked.brief!)}>Open it</button>}</p>
        )}
        {checked?.ok && (
          <div className="preview">
            <h3>This will be added</h3>
            <ul>
              {checked.items.map((i) => (
                <li key={i.question.text} className={i.settled ? 'skipped' : undefined}>
                  <p>{i.question.text}</p>
                  {i.question.kind === 'text' ? <p className="client">“{i.value}”</p> : <p><strong>{valueName(i)}</strong></p>}
                  <small>{i.settled ? 'Already settled, so this one is skipped' : i.question.kind === 'text' ? 'Typed by client, checked like any other answer' : 'Picked by client'}</small>
                </li>
              ))}
            </ul>
            <p className="why">BriefReady can’t prove who sent a reply. Only add it if it came from your client.</p>
            <div className="row">
              <button type="button" className="primary" onClick={add}>Add these answers</button>
              <button type="button" className="quiet" onClick={() => setChecked(null)}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    </form>
  );
}
