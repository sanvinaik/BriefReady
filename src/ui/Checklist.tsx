import { askedFor, checklist } from '../engine/outputs';
import { DECISIONS, type Analysis } from '../engine/types';

type Props = { analysis: Analysis; ticked: string[]; onTick: (id: string) => void };

export function Checklist({ analysis, ticked, onTick }: Props) {
  const items = checklist(analysis);
  if (items.length === 0) {
    return (
      <div className="notice">
        <h2>Nothing to check off yet</h2>
        <p>Only things the client clearly asked for appear here. Send the questions first, then add the client’s answers.</p>
      </div>
    );
  }
  const done = items.filter((f) => ticked.includes(f.id)).length;
  return (
    <>
      <p className="lede">Everything the client clearly asked for. Tick each one off as you deliver it. <span role="status">{done} of {items.length} done.</span></p>
      <ul className="checks">
        {items.map((f) => (
          <li key={f.id}>
            <label>
              <input type="checkbox" checked={ticked.includes(f.id)} onChange={() => onTick(f.id)} />
              <span><span className="client">“{f.evidence.quote}”</span><small>{DECISIONS.find((d) => d.id === f.decision)!.name}{askedFor(analysis, f) && `, answering “${askedFor(analysis, f)}”`}</small></span>
            </label>
          </li>
        ))}
      </ul>
    </>
  );
}
