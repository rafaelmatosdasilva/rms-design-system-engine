// doc-tables.mjs - the tables in a team's written pages, read one way wherever a page comes from.
//
// A Markdown page's tables are written as one line a row before its sections are read, so their heads were lost, and a
// DSDS page's body keeps them as it wrote them. Here both are read the same: the head, and each row's cells in order,
// an empty cell kept as one, since which column a cell is under is what it means.
//
//   isRow(line)          → whether a line is a table's row (| a | b |)
//   cellsOf(row)         → its cells, in order, each as plain text
//   rowLine(cells)       → the row as one line, as the pages carry it ("log in: Avoid · sign in")
//   plainWords(text)    → a cell's or a line's words, its marks (bold, code, a link's address) taken off
//   rowLines(rows)       → a table's rows, its head and its rule left out, as list items
//   tablesIn(text)       → [{ title, columns, rows: [[cell, …]] }], title: the heading it is under
// Pure: nothing is read or written here.
import { decodeEntities } from './entities.mjs';

export const RULE = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/;
export const isRow = (line) => /^\s*\|.*\|\s*$/.test(line);
const image = /!\[[^\]]*\]\([^)]*\)/g;
const split = (row) => decodeEntities(String(row).replace(image, '').replace(/<br\s*\/?>/gi, ', ')).trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, '|').trim());
export const plainWords = (c) => c.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/(\*\*|__|~~|`)/g, '').replace(/(?<![\p{L}\p{N}*])\*([^*]+)\*(?![\p{L}\p{N}*])/gu, '$1').replace(/\s+/g, ' ').trim();
export const cellsOf = (row) => split(row).map(plainWords);
export const rowLine = (cells) => { const c = cells.filter(Boolean); return c.length > 1 ? `${c[0]}: ${c.slice(1).join(' · ')}` : c[0] ?? ''; };
export const rowLines = (rows) => rows.filter((r) => !RULE.test(r)).slice(1).map((r) => rowLine(split(r))).filter(Boolean).map((l) => `- ${l}`);

export function tablesIn(text) {
  const out = [], lines = String(text ?? '').split(/\r?\n/);
  let title = '', fenced = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*(```|~~~)/.test(l)) { fenced = !fenced; continue; }
    if (fenced) continue;
    const h = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(l);
    if (h) { title = h[1].replace(/[`*_]/g, '').trim(); continue; }
    // A table: rows with a mark at each end, or a head over a rule of dashes, its marks at the ends left off.
    const open = !isRow(l) && l.includes('|') && (lines[i + 1] ?? '').includes('|') && RULE.test(lines[i + 1] ?? '');
    if (!isRow(l) && !open) continue;
    const rows = [];
    for (; i < lines.length && (open ? lines[i].includes('|') : isRow(lines[i])); i++) rows.push(lines[i]);
    i--;
    const [head, ...body] = rows.filter((r) => !RULE.test(r)).map(cellsOf);
    if (head && body.length) out.push({ title, columns: head, rows: body.map((r) => head.map((_, k) => r[k] ?? '')) });
  }
  return out;
}
