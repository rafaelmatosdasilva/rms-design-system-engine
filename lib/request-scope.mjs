// request-scope.mjs - an edit held to what the request names.
//
// A message that asks to change one card lets an agent edit anything, and an agent fixing a neighbour it was not asked
// about is how one request changes three screens. The route already finds what a request names (route.mjs,
// requestNames): its components, the screens its words name and the files it gives by path. Before a UI edit
// (guard.mjs, the PreToolUse side), the file is placed: the component it belongs to, read from its path the same way
// in Vue, React, Angular and Web Components (Card.vue, Card/index.tsx, card.component.html, acme-card.ts), or the
// screen it is. An edit to a component or a screen the request did not name is held, with what the request covered,
// and the agent asks before widening the change. An edit that follows from a named one passes: the component's own
// story, test, styles or template carry its name.
//
// A limit the person set earlier in the session holds for every later edit too, not only while it is the latest
// message: "only the card", "not the header", "only the tokens", "no new components". Each message of the session is
// kept as it arrives (noteScope, the UserPromptSubmit side), and the limits are read back in order, so a later message
// that names what an earlier one ruled out lifts that limit, and one that names more widens an "only".
//
// A fault the agent finds on the way (an older bug in the same component, a neighbour that looks wrong) is told to the
// person as an item of its own, never fixed inside the change that was asked for: the held edit says so.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, relative, isAbsolute, basename } from 'node:path';
import { requestNames } from './route.mjs';
import { OUT_DIR } from './names.mjs';

const sq = (x) => String(x ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const UI = /\.(css|scss|sass|less|js|jsx|mjs|cjs|ts|tsx|vue|svelte|astro|html?)$/i;
// Folders and file stems that say where code lives or what kind of file it is, never whose it is.
const PLACE = new Set(['src', 'lib', 'app', 'apps', 'components', 'component', 'packages', 'ui', 'shared', 'common', 'index', 'main', 'elements', 'element', 'web', 'styles', 'style']);

// The stems a file's path segment may stand for: Button.stories.tsx and button.component.ts are button, and a custom
// element's tag (acme-button.ts) is also read without its prefix.
const stems = (seg) => {
  const s = String(seg).split('.')[0];
  const out = [s];
  if (/^[a-z][a-z0-9]*-[a-z0-9-]+$/i.test(s)) out.push(s.slice(s.indexOf('-') + 1));
  return out.filter((x) => x && !PLACE.has(x.toLowerCase()));
};
// The component a file belongs to: the deepest segment of its path that names one, a name as written first, then one
// carried with a short prefix of the team's own (HbCard.vue is card). → the component's name, or null.
export function ownerOf(file, components = []) {
  const segs = String(file ?? '').split(/[\\/]+/).filter(Boolean);
  const known = components.map((c) => ({ c, k: sq(c) })).filter((x) => x.k.length >= 3);
  for (let i = segs.length - 1; i >= 0; i--) {
    for (const st of stems(segs[i])) {
      const s = sq(st);
      const exact = known.find((x) => x.k === s);
      if (exact) return exact.c;
      const prefixed = known.filter((x) => s.endsWith(x.k) && s.length - x.k.length <= 3).sort((a, b) => b.k.length - a.k.length)[0];
      if (prefixed) return prefixed.c;
    }
  }
  return null;
}

// The limits a message sets, in English and Portuguese: what not to change, what alone to change, no new components.
const NOT_SAYS = [
  /\b(?:don'?t|do not|never|without)\s+(?:touch|touching|change|changing|edit|editing|modify|modifying|alter|altering)\s+([^.,;:!?\n]+)/gi,
  /\b(?:but|and)\s+not\s+(?:the\s+)?([^.,;:!?\n]+)/gi,
  /\bleave\s+([^.,;:!?\n]+?)\s+(?:alone|as (?:it is|they are)|untouched)\b/gi,
  /\bn[ãa]o\s+(?:mex\w*|toqu\w*|toc\w*|mud\w*|alter\w*|edit\w*)\s+([^.,;:!?\n]+)/gi,
  /\bdeix\w*\s+([^.,;:!?\n]+?)\s+(?:em paz|como est[áa]|quiet[oa]s?)\b/gi,
];
const ONLY_SAYS = /\b(?:only|just|s[óo]|apenas|somente)\s+(?:(?:change|touch|edit|fix|update|modify|mexe\w*|mud\w*|alter\w*|corrig\w*)\s+)?([^.,;:!?\n]+)/gi;
const TOKENS_ONLY = /^\s*(?:the\s+|these\s+|os\s+|estes\s+|esses\s+)?(?:tokens?|theme|tema|design tokens?|vari[áa]ve(?:l|is)|variables?)\b/i;
const NO_NEW = /\bno new components?\b|\b(?:don'?t|do not|never)\s+(?:add|create|make)\s+(?:any\s+)?(?:new\s+)?components?\b|\bsem\s+(?:novos|criar)\s+componentes?\b|\bnenhum componente novo\b|\bn[ãa]o\s+cri\w*\s+(?:nenhum\s+)?componentes?\b/i;

const keysOf = (n) => [...n.components.map((c) => `c:${sq(c)}`), ...n.pages.map((p) => `p:${p}`), ...n.files.map((f) => `f:${f}`)];
const fromKeys = (n) => ({ components: n.components, pages: n.pages, files: n.files });
const none = () => ({ components: [], pages: [], files: [] });
const add = (a, b) => ({ components: [...new Set([...a.components, ...b.components])], pages: [...new Set([...a.pages, ...b.pages])], files: [...new Set([...a.files, ...b.files])] });
const empty = (n) => !n.components.length && !n.pages.length && !n.files.length;

// What one message limits. ctx: { components, pages } as the route reads them.
export function limitsIn(text, ctx = {}) {
  const t = String(text ?? '');
  let not = none();
  for (const re of NOT_SAYS) for (const m of t.matchAll(re)) not = add(not, requestNames(` ${m[1]} `, ctx));
  let only = null;
  for (const m of t.matchAll(ONLY_SAYS)) {
    if (TOKENS_ONLY.test(m[1])) { only = 'tokens'; break; }
    const n = requestNames(` ${m[1]} `, ctx);
    if (!empty(n)) only = only && only !== 'tokens' ? add(only, n) : n;
  }
  return { not, only, noNew: NO_NEW.test(t) };
}

// The session's limits, read back in order from its messages (oldest first; the latest last). → { not: Map(key →
// { name, said }), only: { names | 'tokens', said } | null, noNew: said | null, latest: what the latest message names }
export function sessionScope(messages = [], ctx = {}) {
  const not = new Map();
  let only = null, noNew = null, latest = none();
  for (const said of messages.map((m) => String(m ?? '')).filter((m) => m.trim())) {
    const lim = limitsIn(said, ctx);
    const forbidden = new Set(keysOf(lim.not));
    const n = requestNames(said, ctx);
    const asked = { components: n.components.filter((c) => !forbidden.has(`c:${sq(c)}`)), pages: n.pages.filter((p) => !forbidden.has(`p:${p}`)), files: n.files.filter((f) => !forbidden.has(`f:${f}`)) };
    for (const k of keysOf(asked)) not.delete(k);                    // named again: the earlier "not" is lifted
    if (lim.only) only = { names: lim.only, said };
    else if (only && only.names !== 'tokens' && !empty(asked)) only = { ...only, names: add(only.names, asked) };
    for (const c of lim.not.components) not.set(`c:${sq(c)}`, { name: c, said });
    for (const p of lim.not.pages) not.set(`p:${p}`, { name: p, said });
    for (const f of lim.not.files) not.set(`f:${f}`, { name: f, said });
    if (lim.noNew) noNew = said;
    latest = fromKeys(asked);
  }
  return { not, only, noNew, latest };
}

const quote = (s) => { const t = String(s).replace(/\s+/g, ' ').trim(); return `"${t.length > 90 ? `${t.slice(0, 87)}...` : t}"`; };
const listOf = (xs) => xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs[0];
const coveredOf = (n) => listOf([...n.components, ...n.pages, ...n.files]);
const ON_THE_WAY = 'A fault found there on the way is told to the person as an item of its own, never fixed inside this change.';
const WIDEN = 'Ask the person before widening the change to it.';
const fileIs = (rel, owner, page) => owner ? `part of ${owner}` : page ? `the screen ${page}` : rel;
const newComponent = (rel) => /\.(vue|jsx|tsx|svelte)$/i.test(rel) && /^[A-Z]/.test(basename(rel)) || /\.component\.ts$|\.element\.ts$/i.test(rel) || /(^|\/)components?\//i.test(rel) && UI.test(rel);

// The verdict on one edit. rel: the file as the project names it. scope: sessionScope(). ctx: { components, pages }.
// isNew: the edit writes a file that is not there yet. → { decision: 'deny', reason } | null
export function scopeVerdict(rel, scope, ctx = {}, { isNew = false } = {}) {
  const f = String(rel ?? '').split('\\').join('/');
  if (!UI.test(f)) return null;
  const owner = ownerOf(f, ctx.components ?? []);
  const page = owner ? null : (ctx.pages ?? []).find((p) => f === p || f.endsWith(`/${p}`)) ?? null;
  const covers = (n) => n.files.some((x) => f === x || f.endsWith(`/${x}`) || basename(f) === x) || (owner && n.components.some((c) => sq(c) === sq(owner))) || (page && n.pages.includes(page));
  const what = fileIs(f, owner, page);
  // Named in the latest message: the person asked for it now, whatever an earlier limit said.
  if (covers(scope.latest)) return null;
  const banned = [...scope.not.values()].find((x) => (owner && sq(x.name) === sq(owner)) || (page && x.name === page) || f === x.name || f.endsWith(`/${x.name}`) || basename(f) === x.name);
  if (banned) return { decision: 'deny', reason: `The person said not to change ${banned.name} (${quote(banned.said)}), and ${basename(f)} is ${what}. ${WIDEN} ${ON_THE_WAY}` };
  if (isNew && scope.noNew && newComponent(f)) return { decision: 'deny', reason: `The person said no new components (${quote(scope.noNew)}), and ${basename(f)} would be a new one. Build with the components the system has. ${WIDEN}` };
  if (!owner && !page) return null;                                  // a helper, a style sheet: not a component or a screen
  if (!empty(scope.latest)) return { decision: 'deny', reason: `The request names ${coveredOf(scope.latest)}, and ${basename(f)} is ${what}, which it did not name. ${WIDEN} ${ON_THE_WAY}` };
  if (scope.only?.names === 'tokens') return { decision: 'deny', reason: `The person limited this work to the tokens (${quote(scope.only.said)}), and ${basename(f)} is ${what}. ${WIDEN} ${ON_THE_WAY}` };
  if (scope.only && !covers(scope.only.names)) return { decision: 'deny', reason: `The person limited this work to ${coveredOf(scope.only.names)} (${quote(scope.only.said)}), and ${basename(f)} is ${what}. ${WIDEN} ${ON_THE_WAY}` };
  return null;
}

// ── The session's messages, kept as they arrive ─────────────────────────────────────────────────────────────────
const scopeFile = (root) => join(root, OUT_DIR, 'request-scope.json');
const KEEP = 60;
// words: the person's words (a command's words after it). A new session starts the list again.
export function noteScope(root, { session = null, words = '' } = {}) {
  try {
    let s = null; try { s = JSON.parse(readFileSync(scopeFile(root), 'utf8')); } catch { /* none yet */ }
    const said = s && s.session === session ? s.said ?? [] : [];
    if (String(words).trim()) said.push(String(words));
    mkdirSync(dirname(scopeFile(root)), { recursive: true });
    writeFileSync(scopeFile(root), JSON.stringify({ session, said: said.slice(-KEEP) }, null, 2) + '\n');
  } catch { /* a help, never a blocker */ }
}
// The session's messages, the latest last: the person's latest message is always the last one, kept or not.
export function sessionMessages(root, { session = null, latest = null } = {}) {
  let s = null; try { s = JSON.parse(readFileSync(scopeFile(root), 'utf8')); } catch { /* none kept */ }
  const said = s && (!session || !s.session || s.session === session) ? [...(s.said ?? [])] : [];
  const flat = (x) => String(x).replace(/\s+/g, ' ').trim();
  if (latest != null && (!said.length || flat(said.at(-1)) !== flat(latest))) said.push(String(latest));
  return said;
}

// The guard's side: the edit of `file` in the project at root, the person's latest message being `latest`.
// state: what the route reads of the project ({ components, pages }), read once by the caller.
export function requestScopeVerdict({ root, file, latest, session = null, state, isNew = null }) {
  if (latest == null || !file || !state) return null;
  const rel = (isAbsolute(String(file)) ? relative(root, String(file)) : String(file)).split('\\').join('/');
  if (rel.startsWith('..')) return null;
  const ctx = { components: state.components ?? [], pages: state.pages ?? [] };
  const scope = sessionScope(sessionMessages(root, { session, latest }), ctx);
  return scopeVerdict(rel, scope, ctx, { isNew: isNew ?? !existsSync(join(root, rel)) });
}
