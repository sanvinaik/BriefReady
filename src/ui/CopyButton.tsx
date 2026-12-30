import { useEffect, useRef, useState } from 'react';

type Props = { label: string; text: () => string; secondary?: boolean };

export function CopyButton({ label, text, secondary }: Props) {
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  useEffect(() => {
    if (manual === null) return;
    dialog.current?.showModal();
    area.current?.select();
  }, [manual]);

  const copy = async () => {
    const value = text();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      setManual(value);
    }
  };

  return (
    <>
      <button className={`${secondary ? 'secondary' : 'primary'} copy`} onClick={copy}>
        <span aria-hidden={copied} className={copied ? 'hide' : undefined}>{label}</span>
        <span role="status" className={copied ? undefined : 'hide'}>{copied && 'Copied'}</span>
      </button>
      {manual !== null && (
        <dialog ref={dialog} className="dialog" aria-label="Copy by hand" onClose={() => setManual(null)}>
          <h2>Copying didn’t work</h2>
          <p>Your browser blocked it. The text is selected, so press Ctrl+C or Cmd+C.</p>
          <textarea ref={area} readOnly value={manual} rows={10} aria-label="Text to copy" />
          <button className="primary" onClick={() => dialog.current?.close()}>Done</button>
        </dialog>
      )}
    </>
  );
}
