import { useState, type Dispatch } from 'react';
import { compose, FORMATS, type Format } from '../engine/messages';
import { explain, openQuestions, questions, type Asked } from '../engine/outputs';
import { readAnswer } from '../engine/analyse';
import type { Analysis } from '../engine/types';
import { choiceName } from '../engine/picks';
import type { Action, Session } from '../session';
import { tapQuestions } from '../share';
import { CopyButton } from './CopyButton';
import { PasteReply, ShareLink } from './Share';

type Props = {
  analysis: Analysis; briefId: string; session: Session; dispatch: Dispatch<Action>;
  others: () => { id: string; title: string; session: Session }[]; onOpen: (id: string) => void;
};

const FORMAT_NAMES: Record<Format, string> = { email: 'Email', chat: 'Chat', list: 'Plain list' };

export function Questions({ analysis, briefId, session, dispatch, others, onOpen }: Props) {
  const { edits, notes, format, rewording } = session;
  const [said, setSaid] = useState('');
  const list = questions(analysis, edits, notes);
  const taps = tapQuestions(analysis, edits, notes);
  const waiting = openQuestions(analysis, edits, notes).length - list.length;
  const base = compose(list.map((q) => q.text), format);
  const mine = rewording[format];
  const text = mine?.base === base ? mine.text : base;

  const answer = (q: Asked, reply: string) => {
    if (q.kind === 'extra') {
      dispatch({ type: 'note', id: q.id, text: reply });
      setSaid('Saved to More details in the brief.');
      return;
    }
    const { decision, text: question, about, yesNo } = q;
    const next = { decision, question, about, yesNo, text: reply };
    const settled = readAnswer({ ...next, id: 'check' }).some((e) => e.finding.label === 'confirmed');
    dispatch({ type: 'answer', answer: next });
    setSaid(settled ? 'Added to the brief, in the client’s words.' : 'That doesn’t settle it yet, so the question stays open.');
  };

  const reply = (
    <>
      <h2 className="section-title">When they reply</h2>
      <PasteReply session={session} questions={taps} others={others} onOpen={onOpen} dispatch={dispatch} onSaid={setSaid} />
    </>
  );

  return (
    <>
      <p className="outcome" role="status">{said}</p>
      {list.length === 0 ? (
        <div className="notice"><h2>No questions left</h2><p>All 13 decisions are settled. Your brief is ready to copy.</p></div>
      ) : (
        <>
          <ShareLink briefId={briefId} session={session} questions={taps} dispatch={dispatch} />
          {session.sent.length > 0 && reply}
          <h2 className="section-title">Or send it as a message</h2>
          <fieldset className="formats">
            <legend>Copy as</legend>
            {FORMATS.map((f) => (
              <label key={f}>
                <input type="radio" name="format" checked={format === f} onChange={() => dispatch({ type: 'format', format: f })} />
                <span>{FORMAT_NAMES[f]}</span>
              </label>
            ))}
          </fieldset>
          <textarea
            className="message" aria-label="Message to send" value={text} rows={Math.min(22, text.split('\n').length + 2)}
            onChange={(e) => dispatch({ type: 'reword', base, text: e.target.value })}
          />
          <div className="bar">
            <CopyButton label="Copy message" text={() => text} />
            {text !== base && <button className="quiet" onClick={() => dispatch({ type: 'reword', base, text: base })}>Undo my changes</button>}
            <p>You send it yourself.</p>
          </div>

          <h2 className="section-title">Or add answers one by one</h2>
          <p className="lede">Each one has to pass the same checks as the message.</p>
          <ol className="asks">
            {list.map((q) => <Ask key={q.kind === 'extra' ? q.id : q.decision} q={q} onAnswer={(t) => answer(q, t)} />)}
          </ol>
          {waiting > 0 && (
            <p className="lede">{waiting} more can wait. Eight is plenty for one message, so these are the ones that matter most.</p>
          )}
        </>
      )}

      {session.sent.length > 0 && list.length === 0 && reply}
      {analysis.answers.length + analysis.picks.length > 0 && (
        <section className="answered" aria-labelledby="answered">
          <h2 id="answered" className="section-title">Answers so far</h2>
          <ul>
            {analysis.picks.map((p) => (
              <li key={`p${p.id}`}>
                <div><p>{p.question}</p><p><strong>{choiceName(p.choice)}</strong></p><small>Picked by client</small></div>
                <button className="quiet" aria-label={`Remove the pick “${choiceName(p.choice)}” for “${p.question}”`} onClick={() => { dispatch({ type: 'unpick', id: p.id }); setSaid('Pick removed.'); }}>Remove</button>
              </li>
            ))}
            {analysis.answers.map((a) => {
              const d = analysis.decisions.find((x) => x.id === a.decision)!;
              const own = d.findings.filter((f) => f.evidence.sourceId === `answer-${a.id}`);
              const open = own.some((f) => f.label === 'unclear');
              return (
                <li key={a.id}>
                  <div>
                    <p>{a.question}</p>
                    <p className="client">“{a.text}”</p>
                    {own.length === 0
                      ? <small>Replaced by a later answer</small>
                      : <small className={open ? 't-unclear' : 't-confirmed'}>{open ? `Still open: ${explain(d)}` : own.every((f) => f.label === 'confirmed' && f.ruledOut) ? `Rules out ${own[0]!.topic}` : `Added to ${d.name}`}</small>}
                  </div>
                  <button className="quiet" aria-label={`Remove the answer “${a.text}”`} onClick={() => { dispatch({ type: 'unanswer', id: a.id }); setSaid('Answer removed.'); }}>Remove</button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}

function Ask({ q, onAnswer }: { q: Asked; onAnswer: (text: string) => void }) {
  const [reply, setReply] = useState<string | null>(null);
  const id = `reply-${q.kind === 'extra' ? q.id : q.decision}`;
  const submit = () => {
    if (!reply?.trim()) return;
    onAnswer(reply.trim());
    setReply(null);
  };
  return (
    <li>
      <p>{q.text}</p>
      <small>{q.why}</small>
      {reply === null ? (
        <button className="quiet add" aria-label={`Add their answer to “${q.text}”`} onClick={() => setReply('')}>Add their answer</button>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <label htmlFor={id}>{q.kind === 'extra' ? 'What they said, in your words or theirs' : 'What they said, word for word'}</label>
          <textarea
            id={id} rows={2} autoFocus value={reply} onChange={(e) => setReply(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setReply(null);
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
            }}
          />
          <div className="row">
            <button className="primary small" type="submit">{q.kind === 'extra' ? 'Save their reply' : 'Check their answer'}</button>
            <button className="quiet" type="button" onClick={() => setReply(null)}>Cancel</button>
          </div>
        </form>
      )}
    </li>
  );
}
