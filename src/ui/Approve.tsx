import { useMemo, useState, type Dispatch } from 'react';
import type { Edits, Notes } from '../engine/outputs';
import type { Analysis } from '../engine/types';
import type { Action, Session } from '../session';
import { checkApproval, sheetHash, sheetOf, sheetTag } from '../signoff';
import { CopyButton } from './CopyButton';

type Props = { analysis: Analysis; briefId: string; session: Session; edits: Edits; notes: Notes; dispatch: Dispatch<Action> };

/** Sending the brief to the client, and recording that they approved this exact version. */
export function Approve({ analysis, briefId, session, edits, notes, dispatch }: Props) {
  const [text, setText] = useState('');
  const [problem, setProblem] = useState('');
  const { tag, link } = useMemo(() => {
    const sheet = sheetOf(analysis, edits, notes, session.fromClient);
    const fragment = sheetHash(briefId, sheet);
    return { tag: sheetTag(briefId, sheet), link: fragment && location.href.split('#')[0]! + fragment };
  }, [analysis, briefId, edits, notes, session.fromClient]);
  const { approval } = session;
  const approved = approval?.tag === tag;
  const shared = session.sheets.includes(tag);

  const read = () => {
    const r = checkApproval(text, tag, session.sheets);
    setProblem(r.ok ? '' : r.message);
    if (r.ok) { dispatch({ type: 'approve', tag: r.tag, on: Date.now() }); setText(''); }
  };

  return (
    <section className="approve no-print" aria-labelledby="approve-title">
      <h2 id="approve-title" className="section-title">Get it approved</h2>
      <div role="status">
        {approved && <p className="stamp">Approved by client <small>{new Date(approval.on).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</small></p>}
        {approval && !approved && <p className="outcome t-unclear">The brief has changed since your client approved it. Send them this version.</p>}
      </div>
      {approved ? <p className="why">If the brief changes, you’ll need their approval again.</p> : !link ? (
        <p className="lede">This brief is too long for a link. Copy it and send the text instead.</p>
      ) : (
        <>
          <p className="lede">Send your client the brief as a page they can read and approve. The link holds everything on this screen, so only send it to them.</p>
          {!shared ? <button className="secondary" onClick={() => dispatch({ type: 'sheet', tag })}>Make the approval link</button> : (
            <div className="enter">
              <div className="row wrap">
                <CopyButton label="Copy approval link" text={() => link} />
                <a className="secondary" href={link} target="_blank" rel="noopener noreferrer">See what they’ll see</a>
              </div>
              <form className="paste-reply" onSubmit={(e) => { e.preventDefault(); read(); }}>
                <label htmlFor="approval">Paste the message they sent back</label>
                <textarea id="approval" rows={2} value={text} onChange={(e) => { setText(e.target.value); setProblem(''); }} />
                <button className="secondary" type="submit" disabled={!text.trim()}>Check their approval</button>
                <p role="status" className="problem">{problem}</p>
                <p className="why">BriefReady can’t prove who sent it. If they asked for a change, paste their message under Changes.</p>
              </form>
            </div>
          )}
        </>
      )}
    </section>
  );
}
