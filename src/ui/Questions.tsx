import { questions, questionsText, type Edits } from '../engine/outputs';
import type { Analysis } from '../engine/types';
import { CopyButton } from './CopyButton';

export function Questions({ analysis, edits }: { analysis: Analysis; edits: Edits }) {
  const list = questions(analysis, edits);
  const open = analysis.decisions.filter((d) => d.label !== 'confirmed' && !edits[d.id]).length;
  if (list.length === 0) {
    return <div className="notice"><h2>No questions left</h2><p>All 13 decisions are confirmed or filled in. Your brief is ready to copy.</p></div>;
  }
  return (
    <>
      <div className="bar">
        <CopyButton label="Copy questions" text={() => questionsText(list)} />
        <p>You send them yourself.</p>
      </div>
      <ol className="asks">
        {list.map((q) => <li key={q.decision}><p>{q.text}</p><small>{q.why}</small></li>)}
      </ol>
      {open > list.length && (
        <p className="lede">{open - list.length} more can wait. Eight is plenty for one message, so these are the ones that matter most.</p>
      )}
    </>
  );
}
