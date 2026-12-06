// Markdown helpers for the generated doc tables: the regions between `<!-- data:id -->` and
// `<!-- /data:id -->`, and the rows of a table. No Node APIs, so the sim's tests can use them.

const OPEN = /^([ \t]*)<!-- data:([a-z0-9-]+) -->$/;
const CLOSE = /^[ \t]*<!-- \/data:([a-z0-9-]+) -->$/;

export interface Region {
  readonly id: string;
  /** The opening marker's indentation, which the region's lines share (a table inside a list item). */
  readonly indent: string;
  /** The region's content without its indentation or the blank lines round it. */
  readonly content: string;
}

/** Splits a doc into text and regions, in order. Throws on an unmatched or nested marker. */
export function splitRegions(text: string): (string | Region)[] {
  const parts: (string | Region)[] = [];
  const lines = text.split('\n');
  let plain: string[] = [];
  let open: { id: string; indent: string; lines: string[]; line: number } | null = null;
  lines.forEach((line, i) => {
    const opening = OPEN.exec(line);
    const closing = CLOSE.exec(line);
    if (open) {
      if (opening) throw new Error(`line ${i + 1}: data:${opening[2]} opens inside data:${open.id} (line ${open.line})`);
      if (closing) {
        if (closing[1] !== open.id) throw new Error(`line ${i + 1}: /data:${closing[1]} closes data:${open.id} (line ${open.line})`);
        parts.push({ id: open.id, indent: open.indent, content: dedent(open.lines, open.indent) });
        open = null;
      } else {
        open.lines.push(line);
      }
      return;
    }
    if (closing) throw new Error(`line ${i + 1}: /data:${closing[1]} has no opening marker`);
    if (opening) {
      parts.push(plain.join('\n'));
      plain = [];
      open = { id: opening[2]!, indent: opening[1]!, lines: [], line: i + 1 };
    } else {
      plain.push(line);
    }
  });
  if (open) throw new Error(`data:${(open as { id: string }).id} is never closed`);
  parts.push(plain.join('\n'));
  return parts;
}

/** Puts a doc back together, each region with the content `render` gives it. */
export function joinRegions(parts: readonly (string | Region)[], render: (region: Region) => string): string {
  return parts
    .map((part) => {
      if (typeof part === 'string') return part;
      const body = render(part)
        .split('\n')
        .map((line) => (line === '' ? '' : part.indent + line));
      return [`${part.indent}<!-- data:${part.id} -->`, '', ...body, '', `${part.indent}<!-- /data:${part.id} -->`].join('\n');
    })
    .join('\n');
}

function dedent(lines: readonly string[], indent: string): string {
  const body = lines.map((line) => (line.startsWith(indent) ? line.slice(indent.length) : line.trimStart()));
  while (body.length > 0 && body[0]!.trim() === '') body.shift();
  while (body.length > 0 && body[body.length - 1]!.trim() === '') body.pop();
  return body.join('\n');
}

/** A markdown table from a header and rows of cells. */
export function table(header: readonly string[], rows: readonly (readonly (string | number)[])[]): string {
  const line = (cells: readonly (string | number)[]) => `| ${cells.join(' | ')} |`.replace(/ {2,}\|/g, ' |');
  return [line(header), `|${header.map(() => '---').join('|')}|`, ...rows.map(line)].join('\n');
}

/** The body rows of the tables in some markdown, as trimmed cells, without the headers and separators. */
export function tableRows(markdown: string): string[][] {
  const rows: string[][] = [];
  const lines = markdown.split('\n').map((l) => l.trim());
  lines.forEach((line, i) => {
    if (!line.startsWith('|') || /^\|[-| :]+\|$/.test(line)) return;
    if (/^\|[-| :]+\|$/.test(lines[i + 1] ?? '')) return; // a header
    rows.push(
      line
        .slice(1, -1)
        .split('|')
        .map((cell) => cell.trim()),
    );
  });
  return rows;
}
