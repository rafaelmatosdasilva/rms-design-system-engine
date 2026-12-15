// handback.mjs - every measured difference says which way to send it back.
//
//   • Figma moved (or no record of an agreement): the code is behind. The change to the declaration at
//     the rule's file:line is written as a patch, .design-system-engine-out/handback/code-changes.diff, which a person
//     applies with `git apply` (or not). Only single-value declarations are patched; the rest are listed.
//   • Code moved: Figma is behind. The Figma change (component, variant, property, value) is listed in
//     .design-system-engine-out/handback/figma-changes.md, with a link to the component.
//   • Both moved: a person decides; listed in the Figma list as a decision.
// Nothing is ever applied here.
import { offered } from './patch-proof.mjs';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { slashed } from './shown-path.mjs';

// The CSS value Figma asks for: its variable when Figma names a token, else its value.
export function wantOf(d) {
  if (d.expectedVar) return `var(${d.expectedVar})`;
  if (d.suggestVar) return `var(${d.suggestVar})`;
  // A fraction of a pixel with no variable behind it is a measured frame (one that hugs its content, 78.79), not a
  // value the design sets: it is listed for a person, never written as a patch.
  const measured = (v) => /^-?\d+\.\d+(px)?$/.test(String(v));
  if (d.figmaValue != null && typeof d.figmaValue !== 'object') return measured(d.figmaValue) ? null : String(d.figmaValue);
  if (typeof d.figma === 'number') return measured(d.figma) ? null : `${d.figma}px`;
  if (/^-?[\d.]+(px|%)?$/.test(String(d.figma))) return measured(d.figma) ? null : String(d.figma);
  return null;
}

// Which declarations a field lives in. `slot` picks a value inside a shorthand: 0 = first, 1 = second.
const FIELD_PROPS = [
  [/^gap\b/, [['gap'], ['column-gap'], ['row-gap']]],
  [/^padding \(top\/bottom\)/, [['padding-block'], ['padding', 0]]],
  [/^padding \(left\/right\)/, [['padding-inline'], ['padding', 1]]],
  [/^padding top\b/, [['padding-top']]], [/^padding bottom\b/, [['padding-bottom']]],
  [/^padding left\b/, [['padding-left']]], [/^padding right\b/, [['padding-right']]],
  [/^radius\b/, [['border-radius']]],
  [/^(min )?height\b/, [['height'], ['min-height']]],
  [/^width\b/, [['width']]],
  [/^font size\b/, [['font-size']]],
  [/^line height\b/, [['line-height']]],
  [/^letter spacing\b/, [['letter-spacing']]],
  [/^colou?r$/, [['color']]],
];

// The patched line, or null when the line holds no declaration this field can change safely.
export function patchLine(line, field, want) {
  const rule = FIELD_PROPS.find(([re]) => re.test(field));
  if (!rule || !want) return null;
  for (const [prop, slot] of rule[1]) {
    const m = line.match(new RegExp(`(^|[\\s;{])(${prop})(\\s*:\\s*)([^;}]+?)(\\s*(!important)?\\s*)(;|}|$)`));
    if (!m) continue;
    const parts = m[4].trim().split(/\s+(?![^(]*\))/);
    let value;
    if (slot == null) { if (parts.length !== 1) return null; value = want; }
    else if (parts.length === 2) { parts[slot] = want; value = parts.join(' '); }
    else if (parts.length === 1 && slot === 0) return null;   // a one-value shorthand sets both axes: by hand
    else return null;
    const start = m.index + m[1].length;
    return line.slice(0, start) + m[2] + m[3] + value + line.slice(start + m[2].length + m[3].length + m[4].length);
  }
  return null;
}

// A unified diff for the patchable differences (one hunk per changed line, one line of context).
export function codePatch(root, diffs) {
  const byFile = new Map(), manual = [];
  for (const d of diffs) {
    const m = String(d.at ?? '').match(/^(.+):(\d+)$/);
    const want = wantOf(d);
    // A global reset (*, html, body, :root) is never patched: the fix belongs on the component's own rule.
    if (!m || !want || /^(html|body|:root|\*)(\s*,\s*(html|body|:root|\*))*$/i.test(String(d.rule ?? '').trim())) { manual.push(d); continue; }
    let text;
    try { text = readFileSync(resolve(root, m[1]), 'utf8'); } catch { manual.push(d); continue; }
    const lines = text.split('\n'), n = Number(m[2]);
    const next = patchLine(lines[n - 1] ?? '', d.field, want);
    if (next == null || next === lines[n - 1]) { manual.push(d); continue; }
    if (!byFile.has(m[1])) byFile.set(m[1], { lines, changes: new Map(), wants: [] });
    byFile.get(m[1]).changes.set(n, next);
    byFile.get(m[1]).wants.push({ file: m[1], line: n, want, d });
  }
  let out = '';
  for (const [file, { lines, changes }] of byFile) {
    out += `--- a/${file}\n+++ b/${file}\n`;
    // Changed lines close together share one hunk, so hunks never overlap.
    const ns = [...changes.keys()].sort((a, b) => a - b);
    const groups = [];
    for (const n of ns) { const g = groups[groups.length - 1]; if (g && n - g[g.length - 1] <= 2) g.push(n); else groups.push([n]); }
    for (const g of groups) {
      const from = Math.max(1, g[0] - 1), to = Math.min(lines.length, g[g.length - 1] + 1);
      const ctx = [];
      for (let i = from; i <= to; i++) {
        if (changes.has(i)) ctx.push(`-${lines[i - 1]}`, `+${changes.get(i)}`);
        else ctx.push(` ${lines[i - 1]}`);
      }
      const len = to - from + 1;
      out += `@@ -${from},${len} +${from},${len} @@\n${ctx.join('\n')}\n`;
    }
  }
  return { diff: out, patched: [...byFile.values()].reduce((k, f) => k + f.changes.size, 0), manual, wants: [...byFile.values()].flatMap((f) => f.wants) };
}

// The patch tried before it is offered (patch-proof.mjs): it applies to the code as it is now, and on the patched copy
// each line it changed holds the value its difference asked for. One that fails is not offered: its differences go back
// to the ones to fix by hand, and the line says why. → { offer, line, manual }
export function codePatchProof(root, p, what = 'the code patch') {
  if (!p?.diff) return { offer: false, line: null, manual: [] };
  const o = offered(root, p.diff, { what, recheck: (read) => (p.wants ?? []).filter((w) => !(read(w.file).split('\n')[w.line - 1] ?? '').includes(w.want)).map((w) => `${w.file}:${w.line} does not hold ${w.want}`) });
  return { offer: o.offer, line: o.line, manual: o.offer ? [] : (p.wants ?? []).map((w) => w.d) };
}

// The Figma side: what to change in the design, per component.
export function figmaChanges(items, linkFor = () => null) {
  const rows = ['# Figma changes to make', '', 'Proposed by rms-design-system-engine. Nothing was changed in Figma.', ''];
  const by = new Map();
  for (const it of items) { if (!by.has(it.d.component)) by.set(it.d.component, []); by.get(it.d.component).push(it); }
  for (const [comp, list] of by) {
    const u = linkFor(comp);
    rows.push(`## ${comp}${u ? `  ([open in Figma](${u}))` : ''}`, '');
    for (const { d, moved } of list) {
      const code = `${d.code}${d.codeVar ? ` via ${d.codeVar}` : ''}`;
      rows.push(moved === 'both-moved'
        ? `- **${d.part ? `${d.part} › ` : ''}${d.field}**: both sides changed since they agreed. Figma ${d.figma}${d.figmaValue ? ` (${d.figmaValue})` : ''}, code ${code}${d.at ? ` (${d.at})` : ''}. Decide which wins.`
        : `- **${d.part ? `${d.part} › ` : ''}${d.field}**: set it to ${d.codeVar ? `the token behind ${d.codeVar}` : code} (now ${d.figma}${d.figmaValue ? `, ${d.figmaValue}` : ''})${d.at ? `. Code: ${d.at}` : ''}`);
    }
    rows.push('');
  }
  return rows.join('\n');
}

// What to build in Figma for each component the code has and Figma does not, so both sides hold it and the match
// can be recorded: its props with their values and default, and the tokens its styles use. Nothing is built here.
// list: [{ name, file, props: [{ name, options?, default?, required? }], tokens: [{ prop, var }] }].
export function figmaToBuild(list) {
  if (!list?.length) return '';
  const rows = ['# Components to build in Figma', '', `Proposed by rms-design-system-engine: ${list.length} component${list.length === 1 ? '' : 's'} the code has and Figma does not. Build each one in Figma with these props and tokens, and the next audit compares it. Nothing was changed in Figma.`, ''];
  for (const c of list) {
    rows.push(`## ${c.name}`, '', `From \`${c.file}\`.`, '');
    const props = c.props ?? [];
    rows.push(props.length ? `- **Props**: ${props.map((p) => `${p.name}${p.options?.length ? ` (${p.options.join(' | ')}${p.default != null ? `, default ${p.default}` : ''})` : p.default != null ? ` (default ${p.default})` : ''}${p.required ? ', required' : ''}`).join('; ')}` : '- **Props**: none the code declares.');
    const byProp = new Map();
    for (const t of c.tokens ?? []) { if (!byProp.has(t.var)) byProp.set(t.var, new Set()); byProp.get(t.var).add(t.prop); }
    rows.push(byProp.size ? `- **Tokens its styles use**: ${[...byProp].map(([v, ps]) => `${v} (${[...ps].join(', ')})`).join('; ')}` : '- **Tokens its styles use**: none (its values are written by hand; bind them to variables in Figma).');
    rows.push('');
  }
  return rows.join('\n');
}

// Writes both files (or removes them when there is nothing to hand back). Returns what it wrote.
const KEEP = 'prop-descriptions.diff';   // prop-descriptions.mjs PATCH_FILE
// The components a scoped run checks (audit.mjs sets them for the checks it runs as scripts), else null: every one.
export function handbackScope(env = process.env) {
  const names = String(env.DESIGN_SYSTEM_ENGINE_HANDBACK_SCOPE ?? '').split(',').map((n) => n.toLowerCase().replace(/[^a-z0-9]/g, '')).filter(Boolean);
  return names.length ? new Set(names) : null;
}
const inScope = (scope, component) => !scope || scope.has(String(component ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''));

export function writeHandback(root, outDir, { codeDiffs, figmaItems, linkFor, scope = handbackScope() }) {
  // A run scoped to some components hands back only theirs: a patch for another one was never asked about.
  codeDiffs = codeDiffs.filter((d) => inScope(scope, d.component));
  figmaItems = figmaItems.filter((it) => inScope(scope, it.d?.component));
  const dir = join(root, outDir, 'handback');
  const res = { code: null, figma: null, patched: 0, manual: [] };
  // Every earlier hand-back file goes, but the drafted prop descriptions: the contracts write those, not this check.
  let kept = null;
  try { kept = readFileSync(join(dir, KEEP), 'utf8'); } catch { /* none written */ }
  rmSync(dir, { recursive: true, force: true });
  if (kept != null) { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, KEEP), kept); }
  if (!codeDiffs.length && !figmaItems.length) return res;
  mkdirSync(dir, { recursive: true });
  if (codeDiffs.length) {
    const p = codePatch(root, codeDiffs);
    const proof = codePatchProof(root, p, 'code-changes.diff');
    res.patched = proof.offer ? p.patched : 0; res.manual = [...p.manual, ...proof.manual]; res.notOffered = proof.line;
    if (p.diff && proof.offer) { writeFileSync(join(dir, 'code-changes.diff'), p.diff); res.code = slashed(join(outDir, 'handback', 'code-changes.diff')); }
  }
  if (figmaItems.length) { writeFileSync(join(dir, 'figma-changes.md'), figmaChanges(figmaItems, linkFor)); res.figma = slashed(join(outDir, 'handback', 'figma-changes.md')); }
  return res;
}
