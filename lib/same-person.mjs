// same-person.mjs - one person under several names in git, said once on the control center.
//
// A person signs their commits with whatever name each computer and each host was set up with, so one page can list the
// same person three times. What says two names are one person is their email, never that the names look alike: two people
// may well share a name. The team's own .mailmap (git's file for this) says it for a person with several emails.
//
//   aliasesFrom(lines)        → { 'Q. Wombat': 'Quokka Wombat' }: each name to the one its person signs with most. lines:
//                               [{ name, mapped, email }], a commit's author or committer each (mapped: git's %aN)
//   sameNames(dirs)           → the same, read from the git of each folder
//   namedOnce(view, aliases)  → the view, every person in it under that one name
//
// The emails are compared while the page is built and never leave this module: no page, file or message holds one.
import { spawnSync } from 'node:child_process';
import { isBot, clean } from './who-did-it.mjs';

// An address many people or machines sign with says nothing of who it is.
const SHARED = /^(no-?reply|root|git|admin|info|dev|developer|build|ci|user|me|you|test)@|@(localhost|.*\.local(domain)?|.*\(none\)|example\.(com|org|net)|[^@]*\.(test|example|invalid))$|^[^@]*$/i;

export function aliasesFrom(lines = []) {
  const people = new Map(), emails = new Map();
  for (const l of lines) {
    const email = String(l.email ?? '').trim().toLowerCase(), name = clean(l.name), mapped = clean(l.mapped ?? l.name);
    if (!name || !email || SHARED.test(email) || isBot(name)) continue;
    const p = people.get(email) ?? people.set(email, { names: new Map(), said: null }).get(email);
    for (const n of new Set([name, mapped])) { p.names.set(n, (p.names.get(n) ?? 0) + (n === mapped ? 1 : 0)); (emails.get(n) ?? emails.set(n, new Set()).get(n)).add(email); }
    if (mapped !== name) p.said = mapped;   // the team's .mailmap has the last word
  }
  const out = {};
  for (const { names, said } of people.values()) {
    if (names.size < 2) continue;
    // The name signed with most, then one with a surname over an account's.
    const best = said ?? [...names].sort((a, b) => b[1] - a[1] || /\s/.test(b[0]) - /\s/.test(a[0]) || a[0].localeCompare(b[0]))[0][0];
    // A name two emails use may be two people: it stays as it is.
    for (const n of names.keys()) if (n !== best && emails.get(n).size === 1) out[n] = best;
  }
  return out;
}

export function sameNames(dirs = []) {
  const lines = [];
  for (const dir of new Set(dirs)) {
    const r = spawnSync('git', ['log', '--max-count=5000', '--format=%an%x1f%aN%x1f%aE%n%cn%x1f%cN%x1f%cE'], { cwd: dir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (r.status === 0) for (const l of r.stdout.split('\n')) { const [name, mapped, email] = l.split('\x1f'); if (email) lines.push({ name, mapped, email }); }
  }
  return aliasesFrom(lines);
}

const PEOPLE = new Set(['by', 'author', 'reviewer', 'authorSaid', 'editors', 'maybe']);
export function namedOnce(view, aliases = {}) {
  if (!Object.keys(aliases).length) return view;
  const one = (n) => (Object.hasOwn(aliases, n) ? aliases[n] : n);
  const said = (s) => {
    const head = /^Done by /.exec(s)?.[0] ?? '';
    const list = s.slice(head.length).split(', ').map((x) => [...new Set(x.split(' · pushed by ').map(one))].join(' · pushed by '));
    return head + [...new Set(list)].join(', ');
  };
  const walk = (x) => {
    if (!x || typeof x !== 'object') return;
    for (const [k, v] of Object.entries(x)) {
      if (PEOPLE.has(k) && typeof v === 'string') x[k] = said(v);
      else if (PEOPLE.has(k) && Array.isArray(v) && v.every((n) => typeof n === 'string')) x[k] = [...new Set(v.map(said))];
      else walk(v);
    }
  };
  walk(view);
  return view;
}
