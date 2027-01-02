// part-words.mjs - a component made of named parts (part-groups.mjs reads them), in words and as code: for the contract,
// the catalog, the query, the page check and the control center alike. It reads no file, so anything can use it.
import { offered } from './retired-props.mjs';
import { optionWords } from './tag-use.mjs';

// A group as lines an agent reads: how each part is written, what it takes, and what the team's examples put it in.
// props: as the code has them ({ options }) or as the catalog does ({ values }).
export function groupLines(g, { indent = '  ' } = {}) {
  const lines = [`${indent}${g.draws ? 'its parts, each written on its own' : `<${g.name}> alone draws nothing, write its parts`}:`];
  for (const p of g.parts) {
    const props = Object.entries(offered(p.props ?? {})).map(([n, d]) => `${optionWords(d.codeName ?? n, d.options ?? d.values, { open: d.open })}${d.required ? '*' : ''}`);
    const takes = p.unread ? p.unread : props.length ? `props: ${props.join(', ')}` : 'takes no prop';
    const at = p.inside?.flatMap((i) => i.at).slice(0, 1)[0];
    lines.push(`${indent}  <${p.call}>  ${takes} · ${insideWords(g, p)}${at ? ` (${at})` : ''}${p.events?.length ? ` · events: ${p.events.join(', ')}` : ''}${p.slots?.named?.filter((s) => s !== 'children').length ? ` · slots: ${p.slots.named.filter((s) => s !== 'children').join(', ')}` : ''}`);
  }
  if (g.example) lines.push(`${indent}  together, as the team writes it (${g.example.file}:${g.example.line}): ${g.example.code.replace(/\s*\n\s*/g, ' ')}`);
  return lines;
}
// Code cut out of a file, back at the margin: its first line starts there already, and the rest move as its last line does.
const atMargin = (code) => { const by = /\n([ \t]*)[^\n]*$/.exec(code)?.[1] ?? ''; return by ? code.split('\n').map((l) => (l.startsWith(by) ? l.slice(by.length) : l)).join('\n') : code; };
// The parts put together as code: the team's own example, else each part on a line of its own, since no example says what
// goes in what.
export const partsWritten = (g) => (g.example ? atMargin(g.example.code) : null) ?? g.parts.map((p) => `<${p.call}${p.element ? `></${p.call.split(' ')[0]}>` : ' />'}`).join('\n');
// Why the outer name is never written alone, for a check to say.
export const aloneWords = (g) => `draws nothing by itself: write its parts (${g.parts.slice(0, 6).map((p) => `<${p.call}>`).join(', ')}${g.parts.length > 6 ? ` and ${g.parts.length - 6} more` : ''})${g.example ? `, as in ${g.example.file}:${g.example.line}` : ''}`;

// Where a part goes, in words: "inside Foldout.Root", or that no example says.
export function insideWords(g, p) {
  if (p.inside?.length) return `inside ${p.inside.map((i) => (i.part === g.name ? g.name : g.parts.find((x) => x.name === i.part)?.call ?? i.part)).join(' or ')}`;
  if (p.name === 'Root') return 'around the others';
  if (p.shown) return 'the examples show it in no other part';
  return 'no example shows where it goes: ask, never guess';
}
