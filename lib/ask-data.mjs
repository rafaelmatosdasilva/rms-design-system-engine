// ask-data.mjs - what Ask knows about the engine, read from the engine's own docs each time a control center is built.
//
// Ask (templates/control-center/js/42-ask.js) answers in the page, with no model and nothing sent anywhere: questions
// about the system from the page's own data, and questions about the engine from what this writes into the page. Every
// fact here is read from the docs as they are on the build's day, never written by hand, so an answer cannot say
// something the docs stopped saying:
//   docs      every section of the technical documentation (docs/*.md, its studies) and the README, by heading: its
//             trail, its address on GitHub and its text in blocks, with the questions it answers (section-questions.json)
//   help      each part of the features page: its stage, why it matters, what it does today, its bullets, what to ask
//             and its checks as the page counts them
//   facts     what the setup and audit pages list: what the engine needs, what it can do without, the hosts it reads,
//             the gates it runs and the ways it reads Figma
//   reach     the audit page's What is measured, and where it stops: each check, what it reads, whether it is measured
//             (yes, partly, no) and where it stops, with the words people ask about it in (reach-words.json), so "does
//             it check the docs' examples?" gets a yes, a partly or a plain no rather than the nearest page
//
//   askData(engine)        → { docs, help, facts, reach }
//   askScript(engine)      → the script the page reads them from (window.CC_ENGINE_DOCS, _HELP, _FACTS, _REACH)
//   askQuestions(engine)   → { '<file>#<anchor>': { q, syn } }, the questions written for each section
//   sectionKey(url)        → '<file>#<anchor>', a section's key in that file
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENGINE_REPO } from './publish-job.mjs';
import { slashed } from './shown-path.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const BLOB = `${ENGINE_REPO.replace(/\.git$/, '')}/blob/main/`;
// The questions people ask of each section, in their own words, and the plain words they use for its terms: written
// once per section beside the template, keyed by the section's file and heading.
export const QUESTIONS = join('templates', 'control-center', 'ask', 'section-questions.json');
// The words people ask about each row of What is measured, and where it stops, keyed by the row's check, and the
// system's own figure an answer adds when the page has one (result).
// The kinds of question people ask about a system, each with its plain form and the ways it is said.
export const ASK_NEEDS = join('templates', 'control-center', 'ask', 'needs.json');
export const ASK_SAME = join('templates', 'control-center', 'ask', 'same-words.json');
export const ASK_WAYS = join('templates', 'control-center', 'ask', 'ways-to-ask.json');
export const REACH_WORDS = join('templates', 'control-center', 'ask', 'reach-words.json');
export const REACH_HEADING = 'What is measured, and where it stops';

// GitHub's own anchor for a heading: lower case, its marks gone, spaces as hyphens.
const anchorOf = (h) => h.toLowerCase().replace(/[`*_]/g, '').replace(/[^a-z0-9 -]/g, '').trim().replace(/ /g, '-');
// Plain words only: links read as their words, tags dropped, and any angle bracket left over from a broken tag dropped
// too, so nothing that reads as markup reaches the page.
const untag = (t) => { let s = t, was; do { was = s; s = s.replace(/<[^<>]*>/g, ''); } while (s !== was); return s.replace(/[<>]/g, ''); };
const plain = (t) => untag(String(t).replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')).trim();
export const sectionKey = (url) => String(url).replace(BLOB, '');

export function askQuestions(engine = ENGINE) {
  try { return JSON.parse(readFileSync(join(engine, QUESTIONS), 'utf8')); } catch { return {}; }
}

// The Markdown files read: the README, and every page under docs/ (its studies too), in a fixed order.
// Never the pages written for whoever changes the engine itself: a team asking about its own components was being
// answered with the engine's repository upkeep - its workflows, its badges, its own test run (the owner's,
// 15 December 2026). Those pages say so in their own first lines, and they are the engine's, not a system's.
export const MAINTAINER_DOCS = new Set(['docs/development.md']);
function docFiles(engine) {
  const walk = (d) => readdirSync(join(engine, d), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.md') && !MAINTAINER_DOCS.has(slashed(join(d, e.name))) ? [slashed(join(d, e.name))] : []));
  return [...(existsSync(join(engine, 'README.md')) ? ['README.md'] : []), ...(existsSync(join(engine, 'docs')) ? walk('docs') : [])];
}

// Each section of one page: a heading of level 2 to 4 (each top heading, on a page made of several, as the README is)
// and what is under it until the next, as paragraphs, list items and table rows. A code block keeps only the requests
// it shows.
function sectionsOf(file, text) {
  const doc = file === 'README.md' ? 'project README' : file.replace(/\.md$/, '').replace(/^docs\//, '');
  const lines = text.split('\n');
  const manyTops = lines.filter((l) => /^# /.test(l)).length > 1;
  const out = [];
  // GitHub numbers a heading said again on the same page (#what-to-ask, #what-to-ask-1): the address is the one it links.
  const seen = {};
  const anchor = (h) => { const a = anchorOf(h), n = seen[a] = (seen[a] ?? -1) + 1; return n ? `${a}-${n}` : a; };
  let title = '', cur = null, trail = [], code = false, joins = false;
  for (const l of lines) {
    let h = /^(#{1,4}) (.+)/.exec(l);
    if (h && !code) {
      const depth = h[1].length + (manyTops ? 1 : 0);
      if (depth === 1) { title = plain(h[2]); continue; }
      if (cur && cur.blocks.length) out.push(cur);
      trail = trail.slice(0, depth - 2); trail[depth - 2] = plain(h[2]);
      cur = { doc, title, heading: plain(h[2]), trail: trail.filter(Boolean).join(' › '), url: `${BLOB}${file}#${anchor(h[2])}`, blocks: [] };
      joins = false;
      continue;
    }
    if (/^```/.test(l)) { code = !code; joins = false; continue; }
    if (!cur || !l.trim()) { joins = false; continue; }
    if (code) { if (/rms-design-system-engine/.test(l)) cur.blocks.push({ k: 'p', t: l.trim().replace(/^[/$]+/, '') }); continue; }
    // A part's link to its technical section, and an address kept for a heading's old name, are no answer to anything.
    if (/^\[How it works\]\([^)]+\)$/.test(l) || /^(<a id="[^"]+"><\/a>)+$/.test(l)) continue;
    if (/^On this page/.test(l) || /^\|[\s:|-]+\|$/.test(l)) continue;
    if (/^\|/.test(l)) {
      joins = false;
      const c = l.split('|').slice(1, -1).map(plain), last = cur.blocks[cur.blocks.length - 1];
      if ((!last || (last.k !== 'row' && last.k !== 'head')) && c.every((x) => /^[A-Z][a-z]+( [a-z]+)*$/.test(x))) cur.blocks.push({ k: 'head', t: '', c });
      // A table that numbers its rows (the parity gates, 1 to 25) keeps the number for the page, never for the answer:
      // quoted with it, a row reads "3: Token values match Figma" (the owner's, 15 December 2026).
      else cur.blocks.push({ k: 'row', t: c.filter(Boolean).filter((x, i) => !(i === 0 && /^\d+$/.test(x))).join(': '), c });
      continue;
    }
    const li = /^\s*(?:[-*]|\d+\.) (.*)/.exec(l);
    // The docs are wrapped at a width: a line that goes on from the one above (no blank line, no new item) is the same
    // sentence, never one of its own, so an answer never quotes half of it (the owner's, 15 December 2026).
    const last = cur.blocks[cur.blocks.length - 1];
    if (!li && joins && last && (last.k === 'p' || last.k === 'li')) { last.t += ' ' + plain(l); continue; }
    cur.blocks.push(li ? { k: 'li', t: plain(li[1]) } : { k: 'p', t: plain(l) });
    joins = true;
  }
  if (cur && cur.blocks.length) out.push(cur);
  return out;
}

// Each part of the features page, as the page says it.
function helpOf(md) {
  const parts = [];
  for (const chunk of md.split(/\n## /).slice(1)) {
    const nl = chunk.indexOf('\n'), name = chunk.slice(0, nl).trim(), body = chunk.slice(nl + 1);
    if (/^(Works with your tools|What you can count on)$/.test(name)) continue;
    const stage = (/^\*\*(Ready to use|Early development|Coming soon)\*\*/m.exec(body) ?? [])[1] ?? null;
    const why = (/\*\*Why it matters:\*\*\s*(.+)/.exec(body) ?? [])[1] ?? '';
    const today = (/^\*Today: (.+)\*$/m.exec(body) ?? [])[1] ?? '';
    const bullets = body.split(/\n### What to ask/)[0].split('\n').filter((l) => /^- /.test(l)).map((l) => plain(l.slice(2))).filter((l) => l.length < 260);
    const asks = body.split('\n').filter((l) => /^\| `/.test(l)).map((l) => {
      const c = l.split('|').slice(1, -1).map((x) => x.trim());
      return { ask: c[0].replace(/^`|`$/g, '').replace(/^[/$]+(?=rms-design-system-engine)/, ''), get: c[1] };
    });
    // Its checks, as the page counts them: "[130 deterministic checks](audit.md#…)"
    const ck = /^\[(\d+) deterministic checks?\]\(([^)]+)\)/m.exec(body);
    parts.push({ name, anchor: anchorOf(name), stage, why, today, bullets, asks, checks: ck ? { n: +ck[1], link: ck[2] } : null });
  }
  return { url: `${BLOB}docs/features.md`, parts };
}

// A table's first column, from the row after its head to its last row.
function column(md, head) {
  const i = md.indexOf(head);
  if (i < 0) return [];
  const rows = [];
  for (const l of md.slice(i).split('\n').slice(2)) { if (!/^\|/.test(l)) break; rows.push(l.split('|').slice(1, -1).map((c) => plain(c.replace(/\*\*/g, '')))); }
  return rows.map((r) => r[0]);
}

function factsOf(setup, audit) {
  const required = column(setup, '| Required | Why |');
  // The gates: the audit page's numbered table, from its first row to the last before it starts again.
  const gates = [];
  for (const l of audit.slice(Math.max(0, audit.indexOf('\n| 1 |') + 1)).split('\n')) {
    const m = /^\| (\d+) \| ([^|]+)\|/.exec(l);
    if (!m) { if (gates.length) break; continue; }
    if (+m[1] !== gates.length + 1) break;
    gates.push(m[2].trim());
  }
  const fr = /`figmaRoute` in `ds-config\.json`: ([^.]+)\./.exec(setup);
  return {
    required,
    optional: column(setup, '| Optional | What you lose without it'),
    hosts: column(setup, '| Host | What the token needs'),
    gates,
    figmaRoutes: fr ? [...fr[1].matchAll(/`([^`]+)`/g)].map((m) => m[1]) : [],
    node: ((required.find((r) => /node/i.test(r)) ?? '').match(/\d+/) ?? [''])[0],
  };
}

// Each row of the audit page's What is measured, and where it stops, as the page says it.
export function reachOf(audit, words = {}) {
  const at = audit.indexOf(`\n## ${REACH_HEADING}\n`);
  if (at < 0) return { url: '', rows: [] };
  const body = audit.slice(at + 1).split(/\n## /)[0];
  const rows = [];
  let inTable = false;
  for (const l of body.split('\n')) {
    if (/^\| Check \| What it reads \| Measured \| Where it stops \|$/.test(l)) { inTable = true; continue; }
    if (!inTable || /^\|[\s:|-]+\|$/.test(l)) continue;
    if (!/^\|/.test(l)) break;
    const [check, reads, measured, stops] = l.split('|').slice(1, -1).map((c) => plain(c.replace(/`([^`]+)`/g, '$1')));
    const w = words[check] ?? {};
    rows.push({ check, reads, measured: measured.toLowerCase(), stops, words: w.words ?? [], ...(w.result ? { result: w.result } : {}) });
  }
  return { url: `${BLOB}docs/audit.md#${anchorOf(REACH_HEADING)}`, rows };
}

export function askData(engine = ENGINE) {
  const read = (f) => { try { return readFileSync(join(engine, f), 'utf8'); } catch { return ''; } };
  const sq = askQuestions(engine);
  const docs = docFiles(engine).flatMap((f) => sectionsOf(f, read(f))).map((s) => {
    // A heading said again on its page shares the questions written for its first.
    const e = sq[sectionKey(s.url)] ?? sq[sectionKey(s.url).replace(/-\d+$/, '')];
    return e ? { ...s, sq: e.q ?? [], syn: e.syn ?? [] } : s;
  });
  let words;
  try { words = JSON.parse(read(REACH_WORDS) || '{}'); } catch { words = {}; }
  let needs;
  try { needs = JSON.parse(read(ASK_NEEDS) || '{}'); } catch { needs = {}; }
  let ways;
  try { ways = JSON.parse(read(ASK_WAYS) || '{}'); } catch { ways = {}; }
  let same;
  try { same = JSON.parse(read(ASK_SAME) || '{}'); } catch { same = {}; }
  return { docs, help: helpOf(read('docs/features.md')), facts: factsOf(read('docs/setup.md'), read('docs/audit.md')), reach: reachOf(read('docs/audit.md'), words), ways, needs, same };
}

// As the page reads it: one script, its text safe inside a <script>.
export function askScript(engine = ENGINE) {
  const { docs, help, facts, reach, ways, needs, same } = askData(engine);
  const js = (v) => JSON.stringify(v).replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  return `window.CC_ENGINE_DOCS=${js(docs)};\nwindow.CC_ENGINE_HELP=${js(help)};\nwindow.CC_ENGINE_FACTS=${js(facts)};\nwindow.CC_ENGINE_REACH=${js(reach)};\nwindow.CC_ASK_WAYS=${js(ways)};\nwindow.CC_ASK_NEEDS=${js(needs)};\nwindow.CC_ASK_SAME=${js(same)};\n`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { docs, help, facts } = askData();
  const sq = askQuestions(), keys = new Set(docs.map((s) => sectionKey(s.url)));
  console.log(`${docs.length} sections, ${docs.filter((s) => s.sq).length} with their questions · ${help.parts.length} parts · ${facts.gates.length} gates`);
  const stale = Object.keys(sq).filter((k) => !keys.has(k));
  if (stale.length) console.log(`questions for sections no longer there (${relative(process.cwd(), join(ENGINE, QUESTIONS))}):\n  ${stale.join('\n  ')}`);
}
