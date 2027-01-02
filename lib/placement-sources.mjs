// placement-sources.mjs - where a team already says how its components sit together, beside the rules of each page.
//
// A page's rules are read by rule-checks.mjs. The same thing is said in its other lines (Common mistakes, When not to
// use, a section on placement), in a decision somebody wrote, and in a story's own notes. Each sentence there that is
// wholly a placement (side-by-side.mjs) is drafted for a person like any rule, with the place it was read from.
//   placementTexts(ROOT, cfg, snap, { codeFiles }) → [{ text, from, page?, component?, wrong? }]
//     wrong: it stands in a list of what not to do, so only a sentence that forbids in its own words is a rule
// Read only: nothing here decides a rule, and one that names a component with no page in the layer is not drafted.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { storiesOf } from './code-grammar.mjs';
import { parseDecision, writtenDecisions } from './decisions.mjs';
import { readRecords } from './decision-records.mjs';
import { slashed } from './shown-path.mjs';

const LISTS = { whenNotToUse: 'When not to use', mistakes: 'Common mistakes', limitations: 'Limitations' };
// A line of a page as its sentences: a list's marks, a table's and a heading's are not words. Code blocks say nothing.
export const sentencesOf = (text) => String(text ?? '').replace(/```[\s\S]*?```/g, '\n').split('\n')
  .map((l) => l.replace(/^\s*(?:[-*+]|\d+[.)]|#+|>|\|)\s*/, '').replace(/\*\*|__/g, '').trim()).filter(Boolean)
  .flatMap((l) => l.split(/(?<=[.!?])\s+(?=[\p{Lu}`<])/u));

// A heading, or a line that only leads a list, for what not to do.
const DONT = /^(?:don'?ts?|do not|avoid|(?:common )?mistakes?|wrong|bad|incorrect|when not to use|anti-?patterns?|limitations?|n[aã]o fazer|evitar|erros?(?: comuns)?|errado)\b[^.]{0,30}$/i;
// A section's sentences, each with whether it stands under such a heading.
export function sectionSentences(title, text) {
  let wrong = DONT.test(String(title ?? '').trim());
  const top = wrong, out = [];
  for (const l of String(text ?? '').replace(/```[\s\S]*?```/g, '\n').split('\n')) {
    const bare = l.replace(/^[\s#>*_-]+|[*_:\s]+$/g, '').replace(/[’‘]/g, "'"), heads = /^\s*(?:#+\s|\*\*[^*]+\*\*:?\s*$)|:\s*$/.test(l) || DONT.test(bare);
    if (heads && bare) { wrong = top || DONT.test(bare); continue; }
    for (const s of sentencesOf(l)) out.push({ text: s, ...(wrong ? { wrong } : {}) });
  }
  return out;
}

// A story file's own words: its comments, and the descriptions it gives. → [{ text, line }]
export function storyWords(text) {
  const t = String(text ?? ''), out = [];
  const at = (i) => t.slice(0, i).split('\n').length;
  for (const m of t.matchAll(/\/\*\*?([\s\S]*?)\*\/|<!--([\s\S]*?)-->/g)) for (const s of sentencesOf((m[1] ?? m[2]).replace(/^\s*\* ?/gm, '').replace(/\s*\n\s*(?=[a-z`<])/g, ' '))) out.push({ text: s, line: at(m.index) });
  for (const m of t.matchAll(/(?:^|[\s;{}])\/\/\s*(.+)$/gm)) for (const s of sentencesOf(m[1])) out.push({ text: s, line: at(m.index + m[0].indexOf('//')) });
  for (const m of t.matchAll(/\b(?:component|story|description)\s*:\s*(?:"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\$]|\\.)*)`)/g)) for (const s of sentencesOf((m[1] ?? m[2] ?? m[3]).replace(/\\n/g, '\n').replace(/\\(.)/g, '$1'))) out.push({ text: s, line: at(m.index) });
  return out;
}

export function placementTexts(ROOT, cfg = {}, snap = null, { codeFiles = {} } = {}) {
  const out = [];
  for (const e of snap?.entities ?? []) {
    if (e.kind === 'token') continue;
    const page = e.name, put = (text, from, title = '') => { for (const s of sectionSentences(title, text)) out.push({ ...s, from, page }); };
    for (const [k, name] of Object.entries(LISTS)) for (const x of e[k] ?? []) put(x?.text ?? x, `the page ${page}, ${name}`, name);
    for (const x of e.sections ?? []) put(x?.text, `the page ${page}, ${x?.title ?? x?.heading ?? x?.name ?? 'a section'}`, x?.title ?? x?.heading ?? x?.name);
    for (const d of e.decisions ?? []) put(parseDecision(d?.text ?? d).what, `a decision on the page ${page}`);
  }
  if (!ROOT) return out;
  let written = null; try { written = readFileSync(join(ROOT, 'DECISIONS.md'), 'utf8'); } catch { /* none written */ }
  if (written) for (const d of writtenDecisions(written)) for (const s of sentencesOf(`${d.what}\n${d.why ?? ''}`)) out.push({ text: s, from: 'DECISIONS.md' });
  // A record the engine saved repeats an answer somebody gave here: only the ones a person wrote are read.
  try { for (const r of readRecords(ROOT, cfg)?.records ?? []) if (!r.saved && !/^(superseded|rejected|deprecated|proposed|draft)/i.test(String(r.status ?? ''))) for (const s of sentencesOf([r.title, r.decision].filter(Boolean).join('\n'))) out.push({ text: s, from: slashed(r.file) }); } catch { /* no records to read */ }
  const read = (p) => { try { return readFileSync(p, 'utf8'); } catch { return null; } };
  for (const [component, file] of Object.entries(codeFiles)) for (const st of storiesOf(ROOT, file, read)) for (const w of storyWords(st.text)) out.push({ text: w.text, from: `${st.file}:${w.line}`, component });
  return out;
}
