export type Person = { name: string; count: number };
export type Chat = { people: Person[]; only: (name: string) => string };

const STAMP = /^[\u200e\u200f\ufeff]*\[?\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4},?\s+\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:\s?[ap]\.?\s?m\.?)?\]?(?:\s+-)?\s+/i;
const NOT_TEXT = /^[\u200e\u200f]*(?:<.*(?:omitted|attached.*)>|.{0,20}\bomitted|this message was deleted|you deleted this message|missed (?:voice|video) call.*)\.?$/i;

/** An exported WhatsApp chat holds both sides, so someone has to say which one is the client. */
export function readChat(text: string): Chat | null {
  const messages: { name: string; lines: string[] }[] = [];
  let last: { name: string; lines: string[] } | null = null;
  for (const line of text.split(/\r?\n/)) {
    const stamp = line.match(STAMP);
    if (!stamp) { last?.lines.push(line); continue; }
    // A dated line with no name is a notice from WhatsApp, not a message.
    const said = line.slice(stamp[0].length).match(/^([^:]{1,60}): ?(.*)$/);
    last = said && { name: said[1]!.trim(), lines: [said[2]!] };
    if (last) messages.push(last);
  }
  if (messages.length < 2) return null;
  const counts = new Map<string, number>();
  for (const m of messages) counts.set(m.name, (counts.get(m.name) ?? 0) + 1);
  return {
    people: [...counts].map(([name, count]) => ({ name, count })),
    only: (name) => messages.filter((m) => m.name === name).map((m) => m.lines.join('\n').trim()).filter((t) => t && !NOT_TEXT.test(t)).join('\n'),
  };
}

const bytesOf = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
function decodeBody(body: string, encoding: string, charset: string): string {
  let bytes: Uint8Array;
  if (/base64/i.test(encoding)) bytes = bytesOf(atob(body.replace(/\s+/g, '')));
  else if (/quoted-printable/i.test(encoding)) {
    bytes = bytesOf(body.replace(/=\r?\n/g, '').replace(/=([\dA-F]{2})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16))));
  } else bytes = bytesOf(body);
  try { return new TextDecoder(charset).decode(bytes); } catch { return new TextDecoder().decode(bytes); }
}

/** Finds the plain text part of an email. `raw` has one character per byte. */
function plainPart(raw: string, depth = 0): string | null {
  const gap = raw.match(/\r?\n\r?\n/);
  if (!gap || depth > 5) return null;
  const head = raw.slice(0, gap.index).replace(/\r?\n[ \t]+/g, ' ');
  const body = raw.slice(gap.index! + gap[0].length);
  const header = (name: string) => head.match(new RegExp(`^${name}:\\s*(.*)$`, 'im'))?.[1] ?? '';
  const type = header('content-type') || 'text/plain';
  const boundary = type.match(/boundary="?([^";]+)"?/i)?.[1];
  if (/^multipart\//i.test(type) && boundary) {
    for (const part of body.split(`--${boundary}`).slice(1)) {
      if (part.startsWith('--')) break;
      const found = plainPart(part.replace(/^[ \t]*\r?\n/, ''), depth + 1);
      if (found !== null) return found;
    }
    return null;
  }
  if (!/^text\/plain/i.test(type) || /attachment/i.test(header('content-disposition'))) return null;
  return decodeBody(body, header('content-transfer-encoding'), type.match(/charset="?([^";\s]+)/i)?.[1] ?? 'utf-8');
}

/** Drops the older messages an email quotes, because those may be your own words. */
const withoutQuoted = (s: string) => s.replace(/^On [^\n]*(?:\n[^\n]*)?wrote:\s*$[\s\S]*/m, '').split('\n').filter((l) => !/^\s*>/.test(l)).join('\n');

export const LARGEST_FILE = 1_000_000;
export type Read = { ok: true; text: string } | { ok: false; problem: string };

export function readFile(name: string, bytes: Uint8Array): Read {
  const no = (problem: string): Read => ({ ok: false, problem });
  if (!/\.(?:txt|md|eml)$/i.test(name)) return no('That kind of file can’t be read. Use a .txt, .md or .eml file, or paste the text.');
  if (bytes.length > LARGEST_FILE) return no('That file is larger than 1 MB. Paste the part you need instead.');
  let text: string | null;
  try {
    if (/\.eml$/i.test(name)) {
      let raw = '';
      for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
      const plain = plainPart(raw);
      if (plain === null) return no('This email has no plain text in it. Open it and paste the message instead.');
      text = withoutQuoted(plain.replace(/\r\n/g, '\n'));
    } else {
      const code = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : 'utf-8';
      text = new TextDecoder(code, { fatal: true }).decode(bytes);
    }
  } catch {
    return no('That file isn’t readable text. Open it and paste the message instead.');
  }
  if (text.includes('\0')) return no('That file isn’t readable text. Open it and paste the message instead.');
  return text.trim() ? { ok: true, text: text.trim() } : no('There’s no text in that file.');
}
