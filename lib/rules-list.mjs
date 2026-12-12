// rules-list.mjs - what the engine holds a design system to, listed: the rules it gives an agent and the checks it runs.
//
//   rms-design-system-engine --rules [<word> …] [--json]
//
// Two lists, both read from where the engine keeps them, so this answer and the ones in the docs cannot drift:
//   the engine's own rules   the first tier an agent reads (agent-rules.mjs ENGINE_RULES); the team's rules are read
//                            after them and win where the two disagree (rule-tiers.mjs)
//   the checks               each part's checks, said as its docs say them (check-counts.mjs PARTS): the Figma
//                            library's rules, the accessibility checks, the guidelines' and the rest
// A word keeps what mentions it, in a part's name or in a rule or check, accents and case ignored; several words keep
// what mentions any of them. No match lists the parts a word can name, and exits 1, as a query that finds nothing does.
// The team's own rules, read against each other, are `--prototype --rules`; this lists what is held, not what clashes.
// Nothing is written and nothing is measured: it reads the engine's own lists, so it needs no project.
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { ENGINE_RULES } from './agent-rules.mjs';
import { PARTS } from './check-counts.mjs';

const ENGINE = dirname(dirname(fileURLToPath(import.meta.url)));
const plain = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const nameOf = (anchor) => anchor.replace(/-/g, ' ');

// The checks of each part, as { part, check }. A part that only counts its checks (parity's gates) has no line to say.
export function allChecks(root = ENGINE) {
  const out = [];
  for (const [part, p] of Object.entries(PARTS)) {
    let says = [];
    try { says = p.says ? p.says(root) : []; } catch { /* its docs are not here: it lists none */ }
    for (const check of says) out.push({ part, check: String(check) });
  }
  return out;
}

// → { engine: [rule], checks: [{ part, check }], parts: [part], matched: bool }
export function rulesList(words = [], root = ENGINE) {
  const asked = words.map(plain).filter(Boolean);
  const hit = (...texts) => !asked.length || asked.some((w) => texts.some((t) => plain(t).includes(w)));
  const all = allChecks(root);
  const engine = ENGINE_RULES.filter((r) => hit(r, 'engine'));
  const checks = all.filter((c) => hit(c.part, nameOf(c.part), c.check));
  return { engine, checks, parts: [...new Set(all.map((c) => c.part))], matched: engine.length + checks.length > 0 };
}

export function format(list) {
  if (!list.matched) return [`Nothing matches. The parts that hold checks: ${list.parts.join(', ')}.`, 'Ask again with one of them, or with a word from a rule.'].join('\n');
  const lines = [];
  if (list.engine.length) lines.push("THE ENGINE'S OWN RULES (read first; the team's rules win where they disagree)", ...list.engine.map((r, i) => `${i + 1}. ${r}`), '');
  const byPart = new Map();
  for (const c of list.checks) byPart.set(c.part, [...(byPart.get(c.part) ?? []), c.check]);
  for (const [part, says] of byPart) lines.push(`${nameOf(part).toUpperCase()} (${says.length} checks)`, ...says.map((s) => `- ${s}`), '');
  return lines.join('\n').trimEnd();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2).filter((a) => a !== '--rules');
  const json = args.includes('--json');
  const list = rulesList(args.filter((a) => a !== '--json'));
  console.log(json ? JSON.stringify({ engine: list.engine, checks: list.checks }, null, 2) : format(list));
  process.exit(list.matched ? 0 : 1);
}
