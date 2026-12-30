import { askedFor, checklist, pickedIn } from '../engine/outputs';
import { pickText } from '../engine/picks';
import { DECISIONS, type Analysis } from '../engine/types';

type Props = { analysis: Analysis; ticked: string[]; onTick: (id: string) => void };

export function Checklist({ analysis, ticked, onTick }: Props) {
  const name = (id: string) => DECISIONS.find((d) => d.id === id)!.name;
  const items = [
    ...checklist(analysis).map((f) => ({
      id: f.id, text: <span className="client">“{f.evidence.quote}”</span>, from: name(f.decision) + (askedFor(analysis, f) ? `, answering “${askedFor(analysis, f)}”` : ''),
    })),
    ...pickedIn(analysis).map((p) => ({ id: `picked/${p.decision}/${p.about ?? ''}/${p.choice}`, text: <span className="item cap">{pickText(p)}</span>, from: `${name(p.decision)}, picked by client` })),
  ];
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
              <span>{f.text}<small>{f.from}</small></span>
            </label>
          </li>
        ))}
      </ul>
    </>
  );
}
