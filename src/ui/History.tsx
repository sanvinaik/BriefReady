import { useRef, useState } from 'react';
import { analyse } from '../engine/analyse';
import { count } from '../engine/outputs';
import { title, type Saved } from '../history';

type Props = {
  briefs: Saved[]; damaged: string[];
  onOpen: (b: Saved) => void; onRename: (b: Saved, name: string) => void; onDuplicate: (b: Saved) => void; onDelete: (key: string) => void;
};

const when = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export function History({ briefs, damaged, onOpen, onRename, onDuplicate, onDelete }: Props) {
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [leaving, setLeaving] = useState<Saved | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  if (briefs.length + damaged.length === 0) return null;

  return (
    <section className="history" aria-labelledby="history-title">
      <h2 id="history-title" tabIndex={-1}>Your briefs</h2>
      <p className="lede">Saved in this browser only.</p>
      <ul>
        {briefs.map((b) => {
          const name = title(b);
          return (
            <li key={b.id}>
              {renaming?.id === b.id ? (
                <form className="row" onSubmit={(e) => { e.preventDefault(); onRename(b, renaming.name.trim()); setRenaming(null); }}>
                  <input aria-label="Name of this brief" autoFocus maxLength={80} value={renaming.name} onChange={(e) => setRenaming({ id: b.id, name: e.target.value })}
                    onKeyDown={(e) => { if (e.key === 'Escape') setRenaming(null); }} />
                  <button className="primary small">Save</button>
                </form>
              ) : (
                <button className="open" onClick={() => onOpen(b)}><strong>{name}</strong><Summary b={b} /></button>
              )}
              <div className="row">
                <button className="quiet" aria-label={`Rename ${name}`} onClick={() => setRenaming({ id: b.id, name: b.name || name })}>Rename</button>
                <button className="quiet" aria-label={`Duplicate ${name}`} onClick={() => onDuplicate(b)}>Duplicate</button>
                <button className="quiet" aria-label={`Delete ${name}`} onClick={() => { setLeaving(b); dialog.current?.showModal(); }}>Delete</button>
              </div>
            </li>
          );
        })}
        {damaged.map((key) => (
          <li key={key}><p>A saved brief that can’t be read</p><div className="row"><button className="quiet" onClick={() => onDelete(key)}>Delete it</button></div></li>
        ))}
      </ul>
      <dialog ref={dialog} className="dialog" aria-labelledby="delete-title">
        <h2 id="delete-title">Delete this brief?</h2>
        <p>“{leaving && title(leaving)}” will be removed from this browser, with its answers and edits. It can’t be undone.</p>
        <div className="row">
          <button className="primary" onClick={() => { if (leaving) onDelete(leaving.id); dialog.current?.close(); }}>Delete it</button>
          <button className="secondary" autoFocus onClick={() => dialog.current?.close()}>Keep it</button>
        </div>
      </dialog>
    </section>
  );
}

function Summary({ b }: { b: Saved }) {
  const s = b.session;
  const time = when.format(b.updated);
  if (s.message === null) return <small>{time}, not read yet</small>;
  const c = count(analyse(s.message, s.answers, s.picks), s.edits);
  return <small>{time}, {c.confirmed} confirmed, {c.picked > 0 && `${c.picked} picked, `}{c.unclear} unclear, {c.missing} missing{c.edited > 0 && `, ${c.edited} by you`}</small>;
}
