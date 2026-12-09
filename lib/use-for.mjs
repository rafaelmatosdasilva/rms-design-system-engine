// use-for.mjs - the component a team names for a purpose, held on every edit.
//
// A team's composition rules come in two kinds. Where a component goes is written under it in the authored contract
// (onlyInside, neverCombineWith). Which component serves a purpose is the other kind: lists on one kind of page are a
// table, a value nobody can edit is text and never a read-only field. The check for hand-built components finds the
// system's component for a purpose by its name alone, which a team with two candidates (a List and a Table) cannot
// steer. So the team writes it, under the component that serves it:
//
//   "Table":     { "useFor": [{ "purpose": "list", "on": "Report", "instead": ["List"] }] }
//   "StaticText": { "useFor": [{ "purpose": "read-only value" }] }
//
//   purpose   one the engine reads from markup (PURPOSE_WORDS): a raw element that says it is built by hand
//   on        optional: the kind of page the rule is for, read from the file's path or a component the page uses
//             whose name starts with it (ReportTemplate, report-page)
//   instead   optional: the system's own components the rule replaces for that purpose
//
// A read-only value is read from what the markup says, never from how it looks: any element or component marked
// readonly, as each framework writes it (readonly, Vue's :readonly="true", Angular's [readonly]="true", React's
// readOnly={true}, aria-readonly="true"). A disabled field is not one: disabled
// is a state of a field that can be edited at another moment.
//
//   useForRules(authored)                       → [{ component, purpose, on, instead }] the rules the team wrote
//   appliesHere(rule, text, file)               → whether the rule is for this page
//   useForFindings(text, addedAt, rules, opts)  → [{ line, text, kind: 'use-for', component, purpose }]
import { PURPOSES } from './scratch-built.mjs';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

// The purposes a rule may name: every purpose the hand-built check reads, and two only a team's rule asks about.
const EXTRA = [
  { id: 'list', purpose: 'a list', says: [/<(?:ul|ol)\b/i, /\brole\s*=\s*["']list["']/i] },
  { id: 'read-only value', purpose: 'a read-only value', says: [] },
];
export const PURPOSE_WORDS = [...PURPOSES.map((p) => p.id), ...EXTRA.map((p) => p.id)];
const byId = new Map([...PURPOSES, ...EXTRA].map((p) => [p.id, p]));
// A purpose as a team may write it: "list", "a list", "Lists", "read-only values".
const purposeOf = (w) => { const k = norm(w).replace(/^an?(?=[a-z])/, '').replace(/s$/, ''); return [...byId.keys()].find((id) => norm(id).replace(/s$/, '') === k) ?? null; };

export function useForRules(authored = {}) {
  const out = [];
  for (const [component, e] of Object.entries(authored?.components ?? {})) {
    for (const r of Array.isArray(e?.useFor) ? e.useFor : []) {
      const purpose = purposeOf(typeof r === 'string' ? r : r?.purpose);
      if (!purpose) continue;
      out.push({ component, purpose, on: typeof r === 'object' && r.on ? String(r.on) : null, instead: Array.isArray(r?.instead) ? r.instead.map(String) : [] });
    }
  }
  return out;
}

export function appliesHere(rule, text = '', file = '') {
  if (!rule.on) return true;
  const k = norm(rule.on);
  if (String(file).split(/[\\/]/).some((part) => norm(part.replace(/\.[^.]+$/, '')).startsWith(k))) return true;
  return [...String(text).matchAll(/<([A-Za-z][\w.-]*)/g)].some((m) => /[A-Z-]/.test(m[1]) && norm(m[1]).startsWith(k));
}

const TAG = /<([A-Za-z][\w.:-]*)\b((?:[^>"'{}]|"[^"]*"|'[^']*'|\{[^{}]*\})*)\/?>/g;
const isRaw = (tag) => /^[a-z][a-z0-9]*$/.test(tag);
const READONLY = /(?:^|\s)(?::readonly\s*=\s*["']true["']|\[readonly\]\s*=\s*["']true["']|readonly(?:\s*=\s*(?:["'](?:readonly|true|)["']|\{\s*true\s*\}))?(?=[\s/>]|$)|aria-readonly\s*=\s*["']true["'])/i;

export function useForFindings(text = '', addedAt = new Set(), rules = [], { file = '', ownFile = false } = {}) {
  if (ownFile || !rules.length) return [];
  const here = rules.filter((r) => appliesHere(r, text, file));
  if (!here.length) return [];
  const out = [], seen = new Set();
  const where = (r) => (r.on ? ` on ${r.on} pages` : '');
  const say = (line, r, opening) => {
    const key = `${line}|${r.component}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ line, kind: 'use-for', component: r.component, purpose: r.purpose, text: `${opening}, and the team's rule makes ${r.component} the component for ${byId.get(r.purpose).purpose}${where(r)}; use ${r.component}, or mark this wrong if the rule does not hold here` });
  };
  String(text).split('\n').forEach((l, i) => {
    const line = i + 1;
    if (!addedAt.has(line)) return;
    for (const m of l.matchAll(TAG)) {
      const [whole, tag, attrs] = m;
      for (const r of here) {
        if (norm(tag) === norm(r.component)) continue;
        const p = byId.get(r.purpose);
        if (r.purpose === 'read-only value') {
          if (READONLY.test(attrs)) say(line, r, `<${tag}> shows a read-only value in a field (read from readonly)`);
          continue;
        }
        if (r.instead.some((c) => norm(c) === norm(tag))) { say(line, r, `<${tag}> is used for ${p.purpose}`); continue; }
        if (!isRaw(tag)) continue;
        const said = p.says.find((re) => re.test(whole));
        if (said) say(line, r, `<${tag}> builds ${p.purpose} by hand`);
      }
    }
  });
  return out;
}
