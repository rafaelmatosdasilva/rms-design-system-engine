// run-diff.mjs - what changed since the last run. The audit records the findings it printed; the
// next run lists the ones that are new, the ones that are gone, and the ones whose count or value
// moved, so a long report still says at a glance what this change did.
//
// A finding is a line the report printed in a failing or warning place:
//   • a failing gate's name, its lines that are not passes, and every ❌ or ⚠️ line under any gate;
//   • after the verdict, every listed item (indented, or a • bullet) under a ⚠️/❌/ℹ️ heading.
// Headers and counts vary with the numbers in them, so each finding is keyed by its section and its
// own text. Two findings whose text differs only in numbers are one finding that changed.
// Pure: the audit reads and writes the file.
import { errorOrGap } from './error-or-gap.mjs';
import { kindOf, rightSide, truthSaid } from './truth.mjs';
import { causeLine, causesSummary } from './difference-cause.mjs';
import { authorityOf } from './authority.mjs';
import { layerOf, doesOf } from './finding-layers.mjs';
import { productIn } from './local-shared.mjs';

const ANSI = /\x1b\[[0-9;]*m/g;
const GATE = /^(✅|❌|⚠️|⏭)\s+\[(\d+)\]\s+(.+?)(?:\s{2}\(.*)?$/;
const HEADING = /^(⚠️|ℹ️|❌|✅|📌|♿|🧭|🎨|🧩|🎯)\s+(?:\[[^\]]+\]\s+)?([^:]+?)(?::|$)/;
// A zero count on a fail line is not a finding: "❌ FAIL  0", "❌ MISSING  0 selectors", "❌ FAIL  0/140 (…)".
export const ZERO_FAIL = /^❌\s+[A-Z][A-Z ?]*?\s+0(\/\d+)?(\s|$)/;

export function collectFindings(lines) {
  const out = new Set();
  let phase = 'gates', section = null, sectionBad = false, inFix = false;
  for (const raw of lines) {
    for (const l0 of String(raw).replace(ANSI, '').split('\n')) {
      const line = l0.replace(/\s+$/, '');
      const t = line.trim();
      if (!t) continue;
      if (/^(PARITY {2}·|GATE SUMMARY)/.test(t)) { phase = 'skip'; continue; }
      if (/^(AUDIT FAILED|ALL GATES PASS|EVERY GATE THAT RAN|NO REGRESSIONS)/.test(t)) { phase = 'advisory'; section = null; continue; }
      // The design's own debt (what the Figma file owes) is not a code finding: never tracked, never in the burndown.
      // Neither is a copy nothing records (🗂, unrecorded.mjs): listed apart, to record or to remove, never a finding.
      if (/^(AI-READINESS SCORECARD|📓|📐|🗂|♿ Accessibility in the Figma file)/.test(t)) { section = null; continue; }
      if (phase === 'gates') {
        const g = line.match(GATE);
        if (g) { section = g[3].trim(); sectionBad = g[1] === '❌'; if (sectionBad) out.add(`${section} :: gate fails`); continue; }
        if (!section || ZERO_FAIL.test(t) || /^─/.test(t)) continue;   // a divider inside a gate's output is no finding
        if (/^(❌|⚠️|✗)/.test(t) || (sectionBad && !/✓|^(✅|ℹ️|➡️|✋)/.test(t))) out.add(`${section} :: ${t}`);
      } else if (phase === 'advisory') {
        if (/^─/.test(t)) { section = t.includes('Accessibility') ? 'Accessibility' : section; inFix = false; continue; }
        const h = !/^\s/.test(line) && line.match(HEADING);
        if (h) { section = h[2].replace(/\d+/g, '#').trim(); continue; }
        // What to do can run to several lines: a finding that owes two people a step each says one numbered line per
        // step. Those lines are the fix, never findings of their own; anything else ends the block at once, so a real
        // finding under a What to do is never swallowed.
        if (/^What to do/.test(t)) { inFix = true; continue; }
        if (inFix) { if (/^\d+\. /.test(t)) continue; inFix = false; }
        if (section && (/^\s{4,}\S/.test(line) || t.startsWith('•')) && !/^(Why it matters|Run with|Want the exact)/.test(t)) out.add(`${section} :: ${t}`);
      }
    }
  }
  return [...out];
}

const shape = (k) => k.replace(/-?\d+(\.\d+)?/g, '#');

export function diffFindings(prev, cur) {
  const p = new Set(prev), c = new Set(cur);
  let added = cur.filter((k) => !p.has(k));
  let gone = prev.filter((k) => !c.has(k));
  const changed = [];
  const goneByShape = new Map();
  for (const k of gone) { const s = shape(k); if (!goneByShape.has(s)) goneByShape.set(s, []); goneByShape.get(s).push(k); }
  added = added.filter((k) => {
    const same = goneByShape.get(shape(k));
    if (!same?.length) return true;
    changed.push({ from: same.shift(), to: k });
    return false;
  });
  const moved = new Set(changed.map((x) => x.from));
  gone = gone.filter((k) => !moved.has(k));
  return { added, gone, changed };
}

// The earlier findings this run cannot speak for, since it did not read where they were: those of a check that did not
// run, and an accessibility one on a component or in a theme the check left out (a11y: those names, or null when it did not
// run or stopped halfway, which leaves every one), with the report's counts of them, which fell for that alone. → { held, rest }: held, kept for the next run that reads them; rest, compared.
export function notReadNow(prev = [], cur = [], names = [], { notRun = [], a11y = [] } = {}) {
  const off = new Set(notRun.map((l) => String(l).replace(/\s{2,}\(.*$/, '').trim())), now = new Set(cur.map(shape)), left = a11y && new Set(a11y);
  const held = [...new Set(prev)].filter((f) => {
    if (now.has(shape(f))) return false;
    const check = f.split(' :: ')[0].trim();
    if (off.has(check)) return true;
    if (check !== 'Accessibility') return false;
    return !left || (left.size > 0 && (/ :: • /.test(f) || [...left].some((n) => f.includes(`(${n})`) || (names.includes(n) && componentOf(f, [n])))));
  });
  const aside = new Set(held);
  return { held, rest: [...new Set(prev)].filter((f) => !aside.has(f)) };
}

export function diffReport(d, { max = 15 } = {}) {
  const lines = [];
  const list = (icon, items, fmt) => {
    for (const x of items.slice(0, max)) lines.push(`     ${icon} ${fmt(x)}`);
    if (items.length > max) lines.push(`       … ${items.length - max} more`);
  };
  const tail = (k) => k.split(' :: ').slice(1).join(' :: ');
  const head = (k) => k.split(' :: ')[0];
  list('new     ', d.added, (k) => `${head(k)}: ${tail(k)}`);
  list('gone    ', d.gone, (k) => `${head(k)}: ${tail(k)}`);
  list('changed ', d.changed, (x) => `${head(x.to)}: ${tail(x.from)}  →  ${tail(x.to)}`);
  return lines;
}

// Burndown: the open findings per component, most first, so a library is worked down one
// component at a time with --component. A finding belongs to the most specific component named in its
// text (buttonPrimary before button; "button-primary" and "radii/chip" count). A gate's own "gate fails"
// line is not a finding of any component. `prev` (the last run's findings for the same scope) gives the
// count each component had then.
const kebab = (x) => x.replace(/([a-z0-9])([A-Z])/g, '$1-$2');
const words = (name) => [name, kebab(name)].map((x) => x.toLowerCase());
export function componentOf(finding, names) {
  // A line that starts with a component's name ("tileCard: …") is that component's, whatever other one it names.
  const lead = /(?:^| :: )\s*([\w/-]+):\s/.exec(String(finding));
  // The code's name for it may be Figma's written another way (tile/Head for tileHead): the same letters count.
  const k = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (lead) { const n = names.includes(lead[1]) ? lead[1] : names.find((x) => k(x) === k(lead[1])); if (n) return n; }
  // The text as written, and with its PascalCase split, so HbIconButton.vue names iconButton.
  const texts = [String(finding).toLowerCase(), kebab(String(finding)).toLowerCase()];
  const hits = names.filter((n) => words(n).some((w) => { const re = new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`); return texts.some((t) => re.test(t)); }));
  const best = hits.reduce((a, n) => (!a || n.length > a.length ? n : a), null);
  // A line that names two components apart (button, badge) is no one component's.
  return best && hits.every((n) => best.toLowerCase().includes(n.toLowerCase())) ? best : null;
}
// Lines that are not a finding of anything: a count ("❌ FAIL  1", "⚠️  NEW SKIP  0"), the fix under a
// finding, a gate that printed no result line.
// A scoped run's note about the findings it left out ("… 2 finding(s) outside badge") names the scope, not a finding of it.
const NOT_A_FINDING = / :: ((❌|⚠️)\s+[A-Z][A-Z ?]*\s+\d|Fix:|⚠️\s+this gate printed no result line|… \d+ finding\(s\) outside )/;
// Work in the Figma file, not in the code the burndown works down: its hygiene, and a state its intent-layer page says
// it owes that Figma has none of (owed-states.mjs).
const FIGMA_WORK = /^Figma file hygiene :: |^States the intent layer owes :: .*, and Figma has none\./;
// Advice on the system's shape (what to prune, what keeps it healthy as it grows): a question for its owners, never an
// open finding to work down nor a difference between Figma and the code.
const ADVICE = /^(System health|Prune candidates) :: /;

export function burndown(findings, names, prev = null) {
  const count = (list) => {
    const by = new Map();
    let loose = 0;
    for (const f of list ?? []) {
      if (/ :: gate fails$/.test(f) || / :: (🔗|↳)/.test(f) || NOT_A_FINDING.test(f) || FIGMA_WORK.test(f) || ADVICE.test(f)) continue;   // a gate's own verdict, a link, a note or a count
      const c = componentOf(f, names);
      if (c) by.set(c, (by.get(c) ?? 0) + 1); else loose++;
    }
    return { by, loose };
  };
  const now = count(findings), was = prev ? count(prev) : null;
  const rows = [...now.by].map(([name, open]) => ({ name, open, was: was ? (was.by.get(name) ?? 0) : null }))
    .sort((a, b) => b.open - a.open || a.name.localeCompare(b.name));
  const done = was ? [...was.by.keys()].filter((n) => !now.by.has(n)).sort() : [];
  return { rows, loose: now.loose, done };
}

export function burndownLines(b, { top = 8, scoped = false } = {}) {
  if (!b.rows.length && !b.done.length) return [];
  const fmt = (r) => `${r.name} ${r.open}${r.was != null && r.was !== r.open ? ` (was ${r.was})` : ''}`;
  const lines = [`Burndown, open findings per component: ${b.rows.slice(0, top).map(fmt).join(' · ') || 'none'}${b.rows.length > top ? ` · ${b.rows.length - top} more` : ''}${b.loose ? ` · ${b.loose} not tied to a component` : ''}`];
  if (b.done.length) lines.push(`   cleared since the last run: ${b.done.join(', ')}`);
  if (b.rows.length && !scoped) {
    // A tie is said, with how it was broken, so whoever reads it does not have to pick.
    const tied = b.rows.slice(1).filter((r) => r.open === b.rows[0].open).map((r) => r.name);
    lines.push(`   next up: ${b.rows[0].name}${tied.length ? ` (tied with ${tied.join(', ')} at ${b.rows[0].open}; a tie goes in name order)` : ''}. Run with --component ${b.rows[0].name}, fix, run again.`);
  }
  return lines;
}

// ── The one list of differences between Figma and the code ──────────────────────────────────────────────────────
// Every finding of this run that is a difference between the two sides (not the freshness of the data, not an
// accessibility note), grouped by the component it names, else under "the whole system", each marked new when the
// last run did not have it. Written to <out>/differences.md and differences.json; the control center reads the JSON, so
// a component's page lists its own open differences, and the hand-back files say how each side would change.
const NOT_A_DIFFERENCE = /^(Data is up to date|Accessibility[^:]*|Token contrast|What this audit actually checked|Exemption debt|System health|Prune candidates) :: /;
// A line that points at a difference rather than being one: a Figma link, who last changed it, what was skipped,
// how much was compared, the proposed patches. It stays in the audit, next to what it explains.
const POINTER = /^(↳|🔗|⏭|📋|coverage source:|least checked:)|not a difference from Figma|\bskipped\b/;
// The same reading for anything built for a code review: a pointer is shown beside a finding, never as one of its
// own, and a report that gave each a severity would badge "skipped on CI" as an error (findings-report.mjs).
export const isPointer = (evidence) => POINTER.test(String(evidence ?? '').trim());
// ── One model for rules, evidence and verdicts ──────────────────────────────────────────────────────────────────
// Every finding of a run as one record, whatever check printed it: the rule (what the check asks, in plain words), the
// evidence (what was found, and where), the verdict (fails: under a gate that failed; advisory: reported, never failing),
// who acts (figma: work in the Figma file; decide: either side, by whoever knows which is right), the component it
// names, whether the last run had it, and whether it is a difference between Figma and the code. The differences list,
// the verification headline and the control center read these records; findings.json keeps them with each gate's verdict.
// rules: { <check>: <plain rule> }, failing: the checks whose gate failed.
const idOf = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
// productOf (a file path → its product's name, usage-map.mjs productResolver): a finding whose files are all one
// product's says which, so its issue and its task are that product's (local-shared.mjs).
// A finding about a product's page says whether the system has the answer (an error, and what to use) or nothing for
// it (a gap, with the need it is asked as), as the edit check's do (error-or-gap.mjs). The system's own findings
// (Figma against its code) are neither, and carry no such word.
const productWord = (evidence) => { const w = errorOrGap(String(evidence).replace(/^\S+\.\w+(?::\d+)?\s+/, ''));   // the finding's own words, past the file it names
  return { ds: w.ds, ...(w.use ? { use: w.use } : {}), ...(w.gap ? { gap: w.gap } : {}) }; };
export function findingRecords(findings = [], names = [], { prev = null, rules = {}, failing = [], productOf = null } = {}) {
  // A finding keeps its identity when only its line number moved (an edit higher up the same file).
  const same = (f) => String(f).replace(/(\.[\w]+):\d+\b/g, '$1');
  const old = new Set((prev ?? []).map(same));
  const bad = new Set(failing);
  return findings.filter((f) => !NOT_A_FINDING.test(f) && !/ :: gate fails$/.test(f)).map((f) => {
    const i = f.indexOf(' :: ');
    const check = i > 0 ? f.slice(0, i) : '';
    const evidence = (i > 0 ? f.slice(i + 4) : f).replace(/^\s*(❌|⚠️|ℹ️)\s*/, '');
    // authority: the level of the order of authority the check's rule stands on (standard, decision or heuristic).
    const product = productIn(evidence, productOf);
    const verdict = bad.has(check) ? 'fails' : 'advisory';
    // layer: who answers it (a rule, guidance, or taste); does: what the check did with it (finding-layers.mjs).
    return { id: idOf(same(f)), check, rule: rules[check] ?? null, authority: authorityOf(check), layer: layerOf(check), does: doesOf({ verdict }), component: componentOf(f, names), evidence, verdict,
      side: FIGMA_WORK.test(f) ? 'figma' : 'decide', new: prev ? !old.has(same(f)) : false, difference: !NOT_A_DIFFERENCE.test(f) && !POINTER.test(evidence.trim()), ...(product ? { product, ...productWord(evidence) } : {}) };
  });
}
// Each gate's own verdict, beside its findings: passes, fails, accepted (its failures are recorded debt) or not checked.
export function gateRecords(gates = [], plain = []) {
  return gates.map((g, i) => ({ check: String(g.label ?? '').replace(/\s{2,}\(.*$/, '').trim(), rule: plain[(g.n ?? i + 1) - 1] ?? null,
    verdict: g.notRun || g.planLimited ? 'not checked' : g.baselined ? 'accepted' : g.pass ? 'passes' : 'fails', layer: 'rule', does: 'catches' }));
}
export function differences(findings = [], names = [], prev = null, { productOf = null } = {}) {
  const items = findingRecords(findings, names, { prev, productOf }).filter((r) => r.difference)
    .map((r) => ({ component: r.component, check: r.check, what: r.evidence, side: r.side, new: r.new, ...(r.product ? { product: r.product } : {}) }));
  const groups = new Map();
  for (const it of items) { const k = it.component ?? ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(it); }
  return { total: items.length, fresh: items.filter((x) => x.new).length, groups: [...groups].sort((a, b) => (a[0] === '') - (b[0] === '') || b[1].length - a[1].length).map(([component, list]) => ({ component: component || null, items: list })) };
}
// What one full run found against the one before it, for the control center: new, no longer found and changed, each with its
// component. A check that did not run this time says nothing about what it found before, so that is never said to be gone.
export function sinceRun(prev, cur = [], names = [], { notChecked = [], max = 60 } = {}) {
  if (!prev?.at) return null;
  const d = diffFindings(prev.findings ?? [], cur), off = new Set(notChecked.map((x) => String(x?.check ?? x).trim()));
  const rows = (list) => findingRecords(list, names).filter((r) => !off.has(r.check) && !/^\d+ .*:$/.test(r.evidence.trim())).map((r) => ({ component: r.component, check: r.check, what: r.evidence }));   // a heading over its lines is no finding
  const added = rows(d.added), gone = rows(d.gone);
  const changed = d.changed.flatMap((x) => { const [to] = rows([x.to]), [from] = rows([x.from]); return to && from ? [{ ...to, from: from.what }] : []; });
  return { from: prev.at, n: { added: added.length, gone: gone.length, changed: changed.length }, added: added.slice(0, max), gone: gone.slice(0, max), changed: changed.slice(0, max) };
}
// Those findings as the page says them: each in plain words, and the ones that are only a line of code counted by their file.
export function sinceSaid(rows = []) {
  const out = [], files = new Map();
  for (const x of rows) {
    const plain = plainDifference(x.what), at = plain === String(x.what).trim() ? /^(?:\[[^\]]*\]\s*)?(\S+\.\w+):\d+\b/.exec(plain)?.[1] : null;
    const row = { component: x.component ?? null, check: plainCheck(x.check), plain, count: 1 };
    if (!at) { out.push(row); continue; }
    const key = `${row.check}|${at}`, had = files.get(key);
    if (had) { had.count++; if (had.component !== row.component) had.component = null; had.plain = `${had.count} lines of ${at} to look at (${row.check})`; } else { files.set(key, row); row.plain = `One line of ${at} to look at (${row.check})`; }
  }
  return [...out, ...files.values()].sort((a, b) => (b.component != null) - (a.component != null));
}
// The verification headline: each Figma component passing, drifting (an open difference between Figma and the
// code; work in the Figma file alone is not drift) or not checked (the measured comparison reached none of its values
// this run). census: this run's census, or null when nothing was measured in a browser.
export function verification(names = [], d = null, census = null) {
  const drifting = new Set((d?.groups ?? []).filter((g) => g.component && g.items.some((i) => i.side !== 'figma')).map((g) => g.component));
  const reached = census ? new Set(Object.entries(census.components ?? {}).filter(([, x]) => x.compared > 0).map(([n]) => n)) : null;
  const out = { passing: [], drifting: [], notChecked: [], measured: !!census };
  for (const n of [...new Set(names)].sort()) (drifting.has(n) ? out.drifting : reached && !reached.has(n) ? out.notChecked : out.passing).push(n);
  return out;
}
// Inside Codex's sandbox (CODEX_SANDBOX, which Codex sets on every command it runs there) Chrome cannot start and
// the network is off, so nothing is measured in a browser and Figma cannot be read. Said with the line, with what to do:
// a Codex run of the skill evaluation relayed "nothing was measured" and never asked to run the engine outside it.
export const SANDBOXED = (env = process.env) => !!env.CODEX_SANDBOX;
// The same, for every run (a scoped one has no headline): said right above the NEXT line, as the step before it, when
// nothing was measured in a browser. → the line, or null.
export function sandboxLine({ measured = false, said = '' } = {}, env = process.env) {
  if (!SANDBOXED(env) || measured || /Codex's sandbox/.test(said)) return null;
  return '⚠️  This ran inside Codex\'s sandbox, where Chrome cannot start and Figma cannot be reached, so nothing was measured in a browser. First run the same command again outside the sandbox (ask to run it with escalated permissions, and the person approves it), then follow the NEXT line below.';
}
export function verificationLine(v, env = process.env) {
  if (!v || !(v.passing.length + v.drifting.length + v.notChecked.length)) return null;
  const few = (list) => (list.length && list.length <= 5 ? ` (${list.join(', ')})` : '');
  return `**Components: ${v.passing.length} passing · ${v.drifting.length} drifting${few(v.drifting)} · ${v.notChecked.length} not checked${few(v.notChecked)}.**${v.measured ? '' : ` Nothing was measured in a browser this run, so passing means the checks that ran found no difference.${SANDBOXED(env) ? ' This ran inside Codex\'s sandbox, where Chrome cannot start and Figma cannot be reached: run the same command again outside the sandbox (ask to run it with escalated permissions, and the person approves it) to measure in a browser.' : ''}`}`;
}
// One line on where a component lives, for the differences list: the products and how many files, what it sits inside.
export function livesLine(u) {
  if (!u) return null;
  const where = (u.products ?? []).map((p) => `${p.name ?? 'this project'} (${p.files} ${p.files === 1 ? 'file' : 'files'})`);
  const parts = [where.length ? `Lives in ${where.join(', ')}` : 'No product code uses it yet', ...(u.inside?.length ? [`inside ${u.inside.join(', ')}`] : [])];
  return `_${parts.join(' · ')}._`;
}
// livesIn: { <component>: the usage map's entry } (contracts' livesIn): each component's heading says where it lives, so
// a difference in a component five products use reads as the larger change it is.
export function differencesMarkdown(d, { at = '', handback = {}, livesIn = {}, truth = null } = {}) {
  const out = ['# Differences between Figma and the code', '',
    `${d.total} open${d.fresh ? `, ${d.fresh} new since the last run` : ''}${at ? ` · ${at}` : ''}. Written by rms-design-system-engine on every full audit: the one list to work from. Each line says what differs and where. Fix the side that is wrong, keep a difference the team decided on (\`--keep\`, with its reason), or accept it as debt to fix later (\`--baseline --findings\`), and the next run takes it off.`];
  if (truth && d.total) out.push('', `Which one is right: ${truthSaid(truth)}${truth.why && !(truth.decided && !truth.evidence) ? ` (${truth.why})` : ''}.`);
  if (d.causes && Object.keys(d.causes).length) out.push('', `Why each is there, where the engine can read it: ${causesSummary(d.causes)}. One it cannot read says the question that would settle it.`);
  if (d.notChecked?.length) out.push('', `Not checked this run, so a difference there would not show: ${d.notChecked.map((n) => `${n.check} (${n.why})`).join(' · ')}.`);
  if (handback.code || handback.figma) out.push('', `How each side would change: ${[handback.code && `the code, \`${handback.code}\` (apply only when you ask)`, handback.figma && `Figma, \`${handback.figma}\``].filter(Boolean).join(' · ')}.`);
  for (const g of d.groups) {
    out.push('', `## ${g.component ?? 'The whole system'} (${g.items.length})`, '');
    const lives = g.component ? livesLine(livesIn[g.component]) : null;
    if (lives) out.push(lives, '');
    for (const it of g.items) out.push(`- ${it.new ? '**new** ' : ''}${it.check ? `${it.check}: ` : ''}${it.what}${it.side === 'figma' ? ' _(in Figma)_' : ''}${it.cause ? ` · _${causeLine(it.cause)}_` : ''}`);
  }
  // The differences the team decided to keep, apart from the open ones, each with why, who and when (without the fix
  // the audit proposes for an open one).
  const say = (w) => String(w ?? '').replace(/\s{2,}→\s+.*$/, '').replace(/\s+\[[^\]]*\]$/, '').trim();
  if (d.kept?.length) {
    out.push('', `## Kept on purpose (${d.kept.length})`, '', 'The team decided to keep these. They never fail a run while their values stay as they are.', '');
    for (const k of d.kept) out.push(`- ${k.component ? `**${k.component}** ` : ''}${k.check}: ${say(k.what)}. _${[k.reason, k.by && `kept by ${k.by}`, k.at && `on ${String(k.at).slice(0, 10)}`, k.truth === 'figma' ? 'Figma is right' : k.truth === 'code' ? 'the code is right' : null, k.review && (k.due ? `to look at again since ${k.review}` : `look again on ${k.review}`)].filter(Boolean).join(' · ')}._`);
  }
  if (d.keptGone?.length) {
    out.push('', `## Kept on purpose, no longer found (${d.keptGone.length})`, '', 'A value changed, or the difference is gone. A changed one is open again above until the team decides on it. Drop the rest with `--unkeep --match <words>`.', '');
    for (const k of d.keptGone) out.push(`- ${k.component ? `**${k.component}** ` : ''}${k.check}: ${say(k.what)} _(${k.reason})_`);
  }
  return out.join('\n') + '\n';
}

// ── A difference in plain English, for people (the control center) ───────────────────────────────────────────────────
// The audit's lines are written for the engine and an agent ("modal.fontSizeVar: contract=null  Figma=\"l\""). Each
// kind is said again as a sentence a designer or developer reads at once; a line no rule knows is kept as it is.
const FIELD = {
  h: 'height', w: 'width', fontSizeVar: 'text size', fontWeightVar: 'text weight', lineHeightVar: 'line height',
  fillStructure: 'fill', strokeOnDefault: 'border at rest', strokeOnAnyState: 'border', innerRadiusVar: 'inner corner radius',
  radiusVar: 'corner radius', gapVar: 'space between its items', paddingVar: 'padding', 'paddingVar.lr': 'padding on the left and right',
  'paddingVar.tb': 'padding on the top and bottom', minHeight: 'minimum height',
};
const unq = (v) => String(v ?? '').trim().replace(/^"(.*)"$/, '$1');
function plainValue(field, raw) {
  const v = unq(raw);
  if (v === 'null' || v === '') return 'none';
  if (/uncontracted/.test(v)) return null;   // the contract does not describe the part
  if (/no longer bound/.test(v)) return 'no token any more';
  if (field === 'fillStructure') return { none: 'no fill', direct: 'a fill on the component itself', before: 'a fill on a layer behind its content' }[v] ?? v;
  if (/^stroke/.test(field)) return v === 'true' ? 'a border' : v === 'false' ? 'no border' : v;
  if (/^(fontSize|fontWeight|lineHeight)Var$/.test(field)) return `the ${v} text style`;
  if (field === 'h' || field === 'w' || field === 'minHeight') return /^\d/.test(v) ? `${v}px` : v;
  if (/^\{/.test(v)) { try { const o = JSON.parse(v); return [o.tb && `${o.tb} on the top and bottom`, o.lr && `${o.lr} on the left and right`].filter(Boolean).join(' and ') || 'none'; } catch { return v; } }
  return v;
}
const WHERE = (s) => (s ? s.replace(/^\(|\)$/g, '').split(' · ').pop() : '');
// The name a person reads for a check, in a table's Type column. Most checks are named in plain words already (Token
// values, Component code); a few carry the audit log's own heading, written for whoever reads the terminal: an arrow,
// a count left as #, "(s)", and a dash with why it matters. Those are said as what they find.
const CHECK_NAMES = [
  [/^code\s*→\s*design drift$/i, 'Props only the code has'],
  [/undefined token reference/i, 'Token that does not exist'],
];
export function plainCheck(check = '') {
  const s = String(check ?? '').trim();
  for (const [re, say] of CHECK_NAMES) if (re.test(s)) return say;
  // Any other log heading: no count, no "(s)", nothing after a dash, no arrow.
  const t = s.replace(/^#\s*/, '').replace(/\(s\)/g, 's').replace(/\s+[—–]\s+.*$/, '').replace(/\s*→\s*/g, ' to ').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : s;
}
export function plainDifference(what = '') {
  const s = String(what).trim();
  let m;
  // A contract field against Figma: "modal.children.header.gapVar: contract=… Figma=…"
  if ((m = /^([\w-]+)\.(.+?):\s*contract=(.+?)\s{1,}Figma=(.+)$/.exec(s))) {
    const [, , path, c, f] = m;
    const part = /^children\.(.+)\.([\w.]+)$/.exec(path);
    const field = part ? part[2] : path;
    const name0 = FIELD[field] ?? field.replace(/Var$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
    const name = (part ? name0.replace(/ its items$/, ' the items') : name0) + (part ? ` in its ${part[1]} part` : '');
    const fv = plainValue(field, f), cv = plainValue(field, c);
    const has = field === 'fillStructure' || /^stroke/.test(field);   // "has no fill", "has a border"
    const say = (v) => (has ? `it has ${v}` : v === 'none' ? `no ${name} is set` : v === 'no token any more' ? `the ${name} no longer uses a token` : `the ${name} is ${v}`);
    if (cv === null) return `In Figma the ${name} is ${fv}, but the code's contract (its written spec) does not describe that part yet.`;
    return `In Figma ${say(fv)}, but the code's contract (its written spec) says ${say(cv)}.`;
  }
  // A measured value: "node font size: Figma m (11px), rendered 13px via --l-size  (.var-name · file:75)  → set …  [code moved, Figma is behind]"
  // A part's own (chip › Label gap), and how the component is put together (anatomy-parity.mjs: "the code writes").
  if ((m = /^([\w/-]+)(?: › (.+?))? (.+?)(?: \(([^)]*=[^)]*)\))?: Figma (.+?), (rendered|the code writes) (.+?)(?:\s+\(([^()]*(?:\([^()]*\))?[^()]*)\))?(?:\s+→\s+(.+?))?(?:\s+\[(.+?)\])?$/.exec(s))) {
    const [, , part, prop0, combo, f, how, r, where, , lead] = m;
    const prop = part ? `${part}'s ${prop0}` : prop0;
    const when = combo ? `When ${combo.replace(/=/g, ' is ').replace(/,\s*/g, ' and ')}, the` : 'The';
    let say;
    const sayLines = (x) => (x === 'wraps' ? 'wraps' : 'stays on one line');
    if (how === 'the code writes') {
      say = prop0 === 'shown' ? `In Figma the ${part} is ${f}, but in the code it is ${r}.`
        : prop0 === 'text style' ? `In Figma the ${part}'s text is set in the ${f} text style, but the code writes ${r.replace(/ by hand$/, '')} by hand.`
        : prop0 === 'corners' ? `In Figma its corners use ${f}, but the code writes ${r}.`
        : prop0 === 'shadow layers' ? `In Figma its shadow has ${f} layer${String(f) === '1' ? '' : 's'}, but the code writes ${r}.`
        : prop0 === 'wrap' ? `In Figma it ${sayLines(f)}, but in the code it ${sayLines(r)}.`
        : `In Figma the ${prop} is ${f}, but the code writes ${r}.`;
    }
    else if (/^paints a background$/.test(f) || f === 'paints a background') say = 'Figma has a background, but the code draws none.';
    else if (/^no background$/.test(f)) say = 'Figma has no background, but the code draws one.';
    else if (/^border on /.test(f)) say = `Figma has a ${f.replace(/^border on /, 'border on the ')}, but the code shows none.`;
    else {
      const sized = !/weight|opacity/i.test(prop);
      const px = (v) => (/opacity/i.test(prop) && /^(0(\.\d+)?|1)(?=\s|$)/.test(v) ? v.replace(/^(0(?:\.\d+)?|1)(?=\s|$)/, (n) => `${Math.round(Number(n) * 100)}%`) : sized && /^\d+(\.\d+)?$/.test(v) ? `${v}px` : /^[a-z]{1,3} \(.+\)$/i.test(v) && /font|line/i.test(prop) ? v.replace(/^(\w+) \((.+)\)$/, 'the $1 text style ($2)') : v);
      const p2 = prop.replace(/\(left\/right\)/, 'on the left and right').replace(/\(top\/bottom\)/, 'on the top and bottom');
      say = `${when} ${p2} is ${px(f)} in Figma and ${px(r).replace(/ via (--[\w-]+)/, ' (from $1)')} in the code.`;
    }
    const file = WHERE(where);
    const leadSay = lead ? /code moved/.test(lead) ? ' The code changed last, so Figma should follow it.' : /Figma moved/.test(lead) ? ' Figma changed last, so the code should follow it.' : '' : '';
    // The fix itself is said once, as the action (plainAction), not here again.
    return `${say}${leadSay}`.replace(/\.\.(\s|$)/g, '.$1') + (file ? ` (${file})` : '');
  }
  // Something the products lay over the component: "node: .a, .b laid over it (file). The component may be missing …"
  if ((m = /^(?:[\w-]+|(a [\w\s]+? \([^)]+\))): (.+?) laid over it \((.+?)\)\. (.+)$/.exec(s))) return `In a product, ${m[2]} ${/,/.test(m[2]) ? 'are' : 'is'} placed on top of ${m[1] ?? 'it'} (${m[3]}). ${m[4]}`;
  // A product's own version of a system component (Gate [10]): "loader: Acme draws its own instead of using it (.a, .b in file)"
  if ((m = /^([\w-]+): (.+?) draws its own instead of using it \((.+) in (.+)\)$/.exec(s))) return `${m[2]} draws its own ${m[1]} (${m[3]}) instead of using the system's (${m[4]}).`;
  // A stroke the code draws that Figma does not have.
  if ((m = /^[\w-]+: "([^"]+)" has `([^`]+)` - Figma has no stroke/.exec(s))) return `The code draws a border (${m[2]} on ${m[1]}); Figma has no border in any variant.`;
  // Contrast: "x [State=Hover · light]: 1.23:1 (needs 4.5:1)  #e8e8e8 (--a) on #ffffff (--b)  (file)"
  if ((m = /^[\w-]+ \[(.+?)\]: ([\d.]+):1 \(needs ([\d.]+):1\)\s+(#\w+) \((--[\w-]+)\) on (#\w+) \((--[\w-]+)\)/.exec(s))) {
    const state = m[1].split(' · ').map((x) => x.replace(/^State=/, '').replace(/^default$/, 'at rest')).join(', in ').replace(/, in (light|dark)$/, ', in $1 mode');
    return `${state[0].toUpperCase()}${state.slice(1)}, its text (${m[5]}) on its background (${m[7]}) has a contrast of ${m[2]} to 1; it needs ${m[3]} to 1 to be read easily.`;
  }
  // A component built otherwise than the others of its type.
  if ((m = /^[\w-]+ is built differently from the other ([\w-]+) components: (.+?) \((.+)\); .+$/.exec(s))) return /^it has no /.test(m[2]) ? `In Figma, ${m[2].replace(/^it/, 'it')}, unlike most ${m[1]} components: ${m[3]}.` : `In Figma, ${m[2]} from the other ${m[1]} components: ${m[3]}.`;
  // A name written otherwise than the rest of the system.
  if ((m = /^[\w/-]+ (property|option) "([^"]+)"(?: of (.+?))? is named differently from the rest of the system: rename it "([^"]+)" in Figma \((.+)\)$/.exec(s))) return `In Figma, the ${m[1]} "${m[2]}"${m[3] ? ` of ${m[3]}` : ''} is written differently from the rest of the system: ${m[5]}.`;
  // Token layering: "· overlay/color"
  if ((m = /^·\s+([\w/ -]+)$/.exec(s))) return `In Figma, ${m[1].trim()} holds a raw colour instead of pointing at another token, as most of the system's tokens do.`;
  return s;
}

// ── What to do about a difference, and where ────────────────────────────────────────────────────────────────
// → { who: 'figma' | 'code' | 'both', todo }. Figma leads unless the engine measured that the code changed last; a
// fix the audit names is said as it is, else the one way to make the two sides agree.
// Where it is fixed once the team has said which source is right (truth.mjs): a difference between Figma and the code goes to
// the side that is wrong for what it is about (a name or structure, a value or behaviour), whatever moved. What is not
// a difference between the two (a name the rest of Figma spells otherwise, a token pointing at a raw colour, a colour
// pair short of contrast, which WCAG decides) is said as before. opts.truth: truthOf(cfg).
// The checks whose findings are a difference between Figma and the code, whatever their words say.
const BETWEEN_CHECKS = /^(Component props match Figma|Token values|Structure|Shadows|Motion|Transitions|All states are built|Sub-components match Figma|Markup|Every mode is covered)$/;
// The component a finding is about when the finding itself carries none: the first word only where the line is led by
// a component (followed by ":" or ".prop:", or a measured value's "name …: Figma …"), else the file the line names, else
// "the component". Never another word of the evidence ("src", "and", a check's name).
const CODE_FILE = /(?:^|[\s(])((?:[\w@.-]+\/)*[\w@.-]+\.(?:vue|[cm]?[jt]sx?|svelte|css|scss|sass|less|html|php|astro))(?::\d+)?\b/;
export function findingSubject(s = '') {
  const t = String(s).trim();
  const led = /^([\w-]+)(?:\.[^\s:]+)?:(?!\/)/.exec(t) ?? /^([\w/-]+)(?: › .+?)? .+?(?: \([^)]*=[^)]*\))?: Figma .+?, (?:rendered|the code writes) /.exec(t);
  const file = CODE_FILE.exec(t);
  if (led && !(file && t.startsWith(file[1]))) return led[1];
  return file ? file[1] : 'the component';
}
export function plainAction(what = '', component = '', { truth = null, check = '' } = {}) {
  const base = plainActionAssumed(what, component);
  if (!truth?.decided) return base;
  const s = String(what).trim();
  if (/\(needs [\d.]+:1\)|^·\s|is named differently from the rest of the system|draws its own instead of using it|The intent layer says/.test(s)) return base;
  const between = /contract=.+Figma=|: Figma .+?, (rendered|the code writes) |\[(code moved|Figma moved|the code is right|Figma is right)|the code names it|^\[[\w/-]+\] /.test(s) || BETWEEN_CHECKS.test(check) || base.who === 'both';
  if (!between) return base;
  const name = component || findingSubject(s);
  const right = rightSide(truth.truth, kindOf(`${check} ${s}`));
  const m = /^([\w/-]+)(?: › (.+?))? (.+?)(?: \([^)]*=[^)]*\))?: Figma (.+?), (?:rendered|the code writes) ([^→[]+?)(?:\s+→|\s+\[|$)/.exec(s) ?? /^([\w-]+)\.(.+?):\s*contract=(.+?)\s{1,}Figma=(.+)$/.exec(s);
  const measured = m && m.length === 6;
  const prop = !m ? null : measured ? `${m[2] ? `${m[2]}'s ` : ''}${m[3].replace(/\(left\/right\)/, 'on the left and right').replace(/\(top\/bottom\)/, 'on the top and bottom')}` : m[2];
  const figmaV = !m ? null : measured ? m[4].trim() : unq(m[4]), codeV = !m ? null : measured ? m[5].trim() : unq(m[3]);
  const said = `${right === 'code' ? 'The code' : 'Figma'} is ${truth.evidence ? 'right here, from what the audit reads' : truth.assumed ? 'taken as right here, the engine\'s default' : 'right here, as your team chose'}.`;
  if (right === 'docs') return { who: 'both', todo: `Check what the docs say about ${name}${prop ? `'s ${prop}` : ''}, then change the side that differs from them.` };
  if (right === 'code') return base.who === 'figma' ? base : { who: 'figma', todo: prop ? `In Figma, set ${name}'s ${prop} to ${codeV}, as the code has it. ${said}` : `In Figma, change ${name} to match the code. ${said}` };
  return base.who === 'code' ? base : { who: 'code', todo: prop ? `In the code, set ${name}'s ${prop} to ${figmaV}, as Figma has it. ${said}` : `In the code, change ${name} to match Figma. ${said}` };
}

function plainActionAssumed(what = '', component = '') {
  const s = String(what).trim();
  const name = component || findingSubject(s);
  let m;
  if ((m = /^([\w-]+)\.(.+?):\s*contract=(.+?)\s{1,}Figma=(.+)$/.exec(s))) {
    const f = unq(m[4]);
    if (/no longer bound/.test(f)) return { who: 'both', todo: `Decide which side is right: bind a token there again in Figma, or take it out of the code's contract (structure-contract.mjs).` };
    return { who: 'code', todo: `Update the code's contract (structure-contract.mjs) for ${name} to say what Figma says.` };
  }
  // A measured value: the property it names ("actionBar min height"), the fix said for that property.
  const measured = /^([\w/-]+)(?: › (.+?))? (.+?)(?: \([^)]*=[^)]*\))?: Figma .+?, (?:rendered|the code writes) /.exec(s);
  const what2 = measured ? `the ${measured[1]}${measured[2] ? `'s ${measured[2]}` : ''} ${measured[3].replace(/\(left\/right\)/, 'on the left and right').replace(/\(top\/bottom\)/, 'on the top and bottom')}` : name;
  const fixFor = (fix) => (/^(in Figma, )?set (it to )?/.test(fix) ? `set ${what2} to ${fix.replace(/^(in Figma, )?set (it to )?/, '')}` : fix);
  if ((m = /\[(code moved, Figma is behind|Figma moved, code is behind)\]/.exec(s))) {
    const fix = (/→\s+(.+?)\s+\[/.exec(s) ?? [])[1];
    if (/code moved/.test(m[1])) return { who: 'figma', todo: fix ? `In Figma, ${fixFor(fix)}.` : `In Figma, change ${what2} to match the code.` };
    return { who: 'code', todo: fix ? `In the code, ${fixFor(fix)}.` : `Make ${what2} in the code match Figma.` };
  }
  if (measured) {
    const fix = (/→\s+(.+?)(?:\s+\[|$)/.exec(s) ?? [])[1];
    return { who: 'code', todo: fix ? `In the code, ${fixFor(fix)}.` : `Make ${what2} in the code match Figma.` };
  }
  if ((m = /^[\w-]+: (.+?) draws its own instead of using it \(/.exec(s))) return { who: 'code', todo: `Use the system's ${name} in ${m[1]} in place of its own.` };
  if (/ has `[^`]+` - Figma has no stroke/.test(s)) return { who: 'both', todo: `Decide: remove the border from the code, or add it to ${name} in Figma.` };
  if (/: [\d.]+:1 \(needs [\d.]+:1\)/.test(s)) return { who: 'figma', todo: `In Figma, pick colours with more contrast for ${name}.` };
  if ((m = /^·\s+([\w/ -]+)$/.exec(s))) return { who: 'figma', todo: `In Figma, point ${m[1].trim()} at another token instead of a raw colour.` };
  if ((m = /^[\w-]+ is built differently from the other ([\w-]+) components: .+?\); (.+), or keep it as a known exception$/.exec(s))) return { who: 'figma', todo: /^check whether/.test(m[2]) ? `In Figma, ${m[2]} (most ${m[1]} components have it), or keep it as a known exception.` : `In Figma, ${m[2]}, as the other ${m[1]} components do, or keep it as a known exception.` };
  if ((m = /^[\w/-]+ (property|option) "([^"]+)"(?: of (.+?))? is named differently from the rest of the system: rename it "([^"]+)" in Figma/.exec(s))) return { who: 'figma', todo: `In Figma, rename the ${m[1]} "${m[2]}" of ${name}${m[3] ? `'s ${m[3]}` : ''} to "${m[4]}". Then update the code's contract to the new name.` };
  // A fault of the component's own code (component-faults.mjs): the code's to fix, the fix said for its kind.
  if (/the writing rules (give|write)|the same date reads two ways/.test(s)) return { who: 'code', todo: 'Write each date as the writing rules give it, through one helper per format, so a date reads the same on every screen.' };
  if (/^[\w/-]+: Shrinks what Figma stretches\. /.test(s)) return { who: 'code', todo: `Let what goes in ${name}'s slot fill its width, as Figma draws it: align-items: stretch on the element around it, or a wrapper with align-self: stretch.` };
  if (/^[\w/-]+: Hides more than in Figma\. /.test(s)) return { who: 'both', todo: `Decide which is right: in the code, hide only what the Figma on/off hides, or in Figma, let it hide those parts too and say so in ${name}'s description.` };
  // Said in the terms of the component's own framework: a React component's line names its .jsx or .tsx file.
  const react = /\.[jt]sx:\d+\)\s*$/.test(s);
  if ((m = /^[\w/-]+: (No style|Fires twice|Same content in every row|Read once|Line breaks lost|Takes HTML in one, text in another)\. /.exec(s))) return { who: 'code', todo: {
    'No style': `Style it in ${name} (or take the class out), so what it wraps is drawn as the system draws it.`,
    'Fires twice': react ? `Call event.stopPropagation() in the inner click, or stop calling the callback on, so one click is one call.` : `Add .stop to the inner click, or stop passing the event on, so one click is one event.`,
    'Same content in every row': react ? `Pass each row to a render prop (renderItem(row)), so every row can show its own content.` : `Pass each row to the slot (a scoped slot), so every row can show its own content.`,
    'Read once': react ? `Read the prop on each render, or let the screen own it (a controlled prop with its onChange), so a screen can change it after it is shown.` : `Follow the prop with a watch, or let the screen own it (v-model), so a screen can change it after it is shown.`,
    'Line breaks lost': `Add white-space: pre-line where ${name} shows it, so a new line in the text is kept.`,
    'Takes HTML in one, text in another': `Make the family agree: the same prop takes the same kind of text in each component.`,
  }[m[1]] };
  // A state the component's intent-layer page says it owes, and one side has none of (owed-states.mjs): that side adds it.
  if ((m = /^[\w/-]+: The intent layer says .+? owes an? (.+?) state, and (Figma|the code) has none\./.exec(s))) return m[2] === 'Figma'
    ? { who: 'figma', todo: `In Figma, add the "${m[1]}" state to ${name}: a value of its state property, or a boolean property for it. Its page in the intent layer says it owes one.` }
    : { who: 'code', todo: `In the code, give ${name} the "${m[1]}" state: a prop for it, or a rule its markup reacts to. Its page in the intent layer says it owes one.` };
  if (/ laid over it /.test(s)) return { who: 'both', todo: `Decide: add a slot or prop for this action to ${name} in Figma (then build it in the code), or leave it as the product's own.` };
  return { who: 'both', todo: 'Decide which side is right, then change the other to match, or keep it as a known exception.' };
}
